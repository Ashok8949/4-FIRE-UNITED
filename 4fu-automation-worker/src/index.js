const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const makeId = () => crypto.randomUUID();

async function writeLog(env, level, eventType, message, metadata = {}) {
  if (!env.DB) return;
  await env.DB.prepare(
    "INSERT INTO activity_logs (id, level, event_type, message, metadata_json) VALUES (?, ?, ?, ?, ?)"
  ).bind(makeId(), level, eventType, message, JSON.stringify(metadata)).run();
}

async function getStatus(env) {
  if (!env.DB) {
    return {
      configured: false,
      database: "missing",
      message: "Create and bind the D1 database before enabling scheduled automation.",
    };
  }

  const [pending, queued, failed, lastRun] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM discovered_items WHERE status = 'pending_approval'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM scheduled_posts WHERE status = 'queued'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM scheduled_posts WHERE status = 'failed'").first(),
    env.DB.prepare("SELECT task_name, status, finished_at FROM automation_runs ORDER BY started_at DESC LIMIT 1").first(),
  ]);

  return {
    configured: true,
    database: "connected",
    pendingApprovals: pending?.total ?? 0,
    scheduledPosts: queued?.total ?? 0,
    failedPosts: failed?.total ?? 0,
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
        version: "1.0.0",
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
        return json({ ok: false, error: "Status query failed" }, 500);
      }
    }

    return json({ ok: false, error: "Not found" }, 404);
  },

  async scheduled(controller, env, ctx) {
    const runId = makeId();
    const startedAt = new Date().toISOString();

    const task = (async () => {
      try {
        if (!env.DB) {
          console.warn("4FU automation cron skipped: D1 binding is not configured.");
          return;
        }

        await env.DB.prepare(
          "INSERT INTO automation_runs (id, task_name, status, started_at, finished_at, message) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(
          runId,
          "scheduled-heartbeat",
          "success",
          startedAt,
          new Date().toISOString(),
          "Cloud scheduler heartbeat completed. Source polling is not enabled until credentials and source registry are configured."
        ).run();

        await writeLog(env, "info", "cron.heartbeat", "Scheduled automation heartbeat completed.", {
          cron: controller.cron || null,
          scheduledTime: controller.scheduledTime || null,
        });
      } catch (error) {
        console.error("4FU automation scheduled task failed:", error);
        try {
          await writeLog(env, "error", "cron.failed", "Scheduled heartbeat failed.", {
            error: String(error?.message || error),
          });
        } catch (logError) {
          console.error("Unable to write automation error log:", logError);
        }
      }
    })();

    ctx.waitUntil(task);
  },
};
