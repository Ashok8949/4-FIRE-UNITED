const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

async function writeLog(env, eventType, message, metadata = {}) {
  if (!env.DB) return;

  await env.DB.prepare(
    "INSERT INTO activity_logs (event_type, message, metadata) VALUES (?, ?, ?)"
  )
    .bind(eventType, message, JSON.stringify(metadata))
    .run();
}

async function getStatus(env) {
  if (!env.DB) {
    return {
      configured: false,
      database: "missing",
      message: "The D1 database binding is not configured.",
    };
  }

  const [pending, scheduled, failed, enabledSources, lastRun] = await Promise.all([
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM approvals WHERE status = 'pending'"
    ).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM scheduled_posts WHERE status = 'scheduled'"
    ).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM scheduled_posts WHERE status = 'failed'"
    ).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM source_registry WHERE enabled = 1"
    ).first(),
    env.DB.prepare(
      "SELECT job_name, status, started_at, finished_at, details FROM automation_runs ORDER BY started_at DESC LIMIT 1"
    ).first(),
  ]);

  return {
    configured: true,
    database: "connected",
    pendingApprovals: pending?.total ?? 0,
    scheduledPosts: scheduled?.total ?? 0,
    failedPosts: failed?.total ?? 0,
    enabledSources: enabledSources?.total ?? 0,
    lastRun: lastRun ?? null,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "4fu-automation-worker",
        version: "1.0.1",
        timestamp: new Date().toISOString(),
      });
    }

    if (request.method === "GET" && url.pathname === "/api/status") {
      const expected = env.ADMIN_API_TOKEN;
      const supplied = request.headers.get("authorization") || "";

      if (!expected || supplied !== `Bearer ${expected}`) {
        return json({ ok: false, error: "Unauthorized" }, 401);
      }

      try {
        return json({ ok: true, status: await getStatus(env) });
      } catch (error) {
        console.error("4FU status query failed:", error);
        return json({ ok: false, error: "Status query failed" }, 500);
      }
    }

    return json({ ok: false, error: "Not found" }, 404);
  },

  async scheduled(controller, env, ctx) {
    const startedAt = new Date().toISOString();

    const task = (async () => {
      if (!env.DB) {
        console.warn("4FU automation cron skipped: D1 binding is not configured.");
        return;
      }

      try {
        const finishedAt = new Date().toISOString();

        await env.DB.prepare(
          "INSERT INTO automation_runs (job_name, status, started_at, finished_at, details) VALUES (?, ?, ?, ?, ?)"
        )
          .bind(
            "scheduled-heartbeat",
            "success",
            startedAt,
            finishedAt,
            "Cloud scheduler heartbeat completed. Source polling and social publishing are not enabled yet."
          )
          .run();

        await writeLog(
          env,
          "cron.heartbeat",
          "Scheduled automation heartbeat completed.",
          {
            cron: controller.cron || null,
            scheduledTime: controller.scheduledTime || null,
          }
        );
      } catch (error) {
        console.error("4FU automation scheduled task failed:", error);

        try {
          await env.DB.prepare(
            "INSERT INTO automation_runs (job_name, status, started_at, finished_at, details) VALUES (?, ?, ?, ?, ?)"
          )
            .bind(
              "scheduled-heartbeat",
              "failed",
              startedAt,
              new Date().toISOString(),
              String(error?.message || error).slice(0, 1000)
            )
            .run();
        } catch (recordError) {
          console.error("Unable to record failed automation run:", recordError);
        }

        try {
          await writeLog(
            env,
            "cron.failed",
            "Scheduled heartbeat failed.",
            { error: String(error?.message || error).slice(0, 1000) }
          );
        } catch (logError) {
          console.error("Unable to write automation error log:", logError);
        }
      }
    })();

    ctx.waitUntil(task);
  },
};
