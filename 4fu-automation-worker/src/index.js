const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const OFFICIAL_SOURCES = [
  {
    source_name: "Free Fire India Official YouTube",
    source_type: "youtube_rss",
    region: "India",
    source_url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC4AB0_ectRryjCF_ugD0U8w",
  },
  {
    source_name: "Garena Free Fire Global YouTube",
    source_type: "youtube_rss",
    region: "Global",
    source_url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC7qTEluetD2pDB7lUBBlKuw",
  },
];

const escapeHtml = (value = "") =>
  value.replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&#x([0-9a-f]+);/gi,
      (_, hex) => String.fromCharCode(parseInt(hex, 16)));

const tagValue = (xml, tag) => {
  const match = xml.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"));
  return match ? escapeHtml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim()) : "";
};

async function writeLog(env, eventType, message, metadata = {}) {
  await env.DB.prepare(
    "INSERT INTO activity_logs (event_type, message, metadata) VALUES (?, ?, ?)"
  ).bind(eventType, message, JSON.stringify(metadata)).run();
}

async function getStatus(env) {
  const [pending, scheduled, failed, enabledSources, lastRun] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM approvals WHERE status = 'pending'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM scheduled_posts WHERE status = 'scheduled'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM scheduled_posts WHERE status = 'failed'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM source_registry WHERE enabled = 1").first(),
    env.DB.prepare("SELECT job_name, status, started_at, finished_at, details FROM automation_runs ORDER BY started_at DESC LIMIT 1").first(),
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

function parseFeed(xml) {
  const entries = [...xml.matchAll(/<(?:entry|item)\\b[\\s\\S]*?<\\/(?:entry|item)>/gi)];
  return entries.map(([entry]) => {
    const videoId = tagValue(entry, "yt:videoId");
    const guid = tagValue(entry, "guid");
    const linkTag = entry.match(/<link\\b[^>]*href=["']([^"']+)["'][^>]*\\/?\s*>/i);
    const linkText = tagValue(entry, "link");
    const url = linkTag?.[1] || linkText || (videoId ? "https://www.youtube.com/watch?v=" + videoId : "");
    const id = videoId || guid || url;
    return {
      externalId: id,
      title: tagValue(entry, "title") || "Untitled feed item",
      description: tagValue(entry, "media:description") || tagValue(entry, "description") || tagValue(entry, "summary"),
      url,
      publishedAt: tagValue(entry, "published") || tagValue(entry, "pubDate") || null,
    };
  }).filter(item => item.externalId && item.url);
}

async function pollSources(env) {
  const sources = await env.DB.prepare(
    "SELECT id, source_name, source_type, region, source_url FROM source_registry WHERE enabled = 1"
  ).all();

  let checked = 0;
  let inserted = 0;
  const errors = [];

  for (const source of sources.results || []) {
    checked++;
    try {
      if (!["youtube_rss", "rss", "atom"].includes(source.source_type)) {
        throw new Error("Unsupported source_type: " + source.source_type);
      }

      const response = await fetch(source.source_url, {
        headers: { "user-agent": "4FU-Automation/1.0 (+https://4fireunited.com)" },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error("Feed returned HTTP " + response.status);

      const xml = await response.text();
      const items = parseFeed(xml).slice(0, 20);

      for (const item of items) {
        const exists = await env.DB.prepare(
          "SELECT id FROM discovered_items WHERE source_id = ? AND external_id = ? LIMIT 1"
        ).bind(source.id, item.externalId).first();
        if (exists) continue;

        await env.DB.prepare(
          "INSERT INTO discovered_items (source_id, external_id, item_type, region, title, description, content_url, published_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new')"
        ).bind(
          source.id,
          item.externalId,
          "news",
          source.region || "Global",
          item.title.slice(0, 500),
          item.description.slice(0, 4000),
          item.url,
          item.publishedAt
        ).run();
        inserted++;
      }

      await env.DB.prepare(
        "UPDATE source_registry SET last_checked_at = ? WHERE id = ?"
      ).bind(new Date().toISOString(), source.id).run();
    } catch (error) {
      const message = String(error?.message || error).slice(0, 500);
      errors.push({ source: source.source_name, error: message });
      await writeLog(env, "source.poll.failed", "Source polling failed.", {
        sourceId: source.id, sourceName: source.source_name, error: message,
      });
    }
  }

  await writeLog(env, "discovery.completed", "Source discovery cycle completed.", {
    checked, inserted, errors: errors.length,
  });
  return { checked, inserted, errors };
}

async function requireAdmin(request, env) {
  const expected = env.ADMIN_API_TOKEN;
  const supplied = request.headers.get("authorization") || "";
  return Boolean(expected && supplied === "Bearer " + expected);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "4fu-automation-worker",
        version: "1.1.0",
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname.startsWith("/api/") && !(await requireAdmin(request, env))) {
      return json({ ok: false, error: "Unauthorized" }, 401);
    }

    if (request.method === "GET" && url.pathname === "/api/status") {
      try {
        return json({ ok: true, status: await getStatus(env) });
      } catch (error) {
        console.error("4FU status query failed:", error);
        return json({ ok: false, error: "Status query failed" }, 500);
      }
    }

    if (request.method === "GET" && url.pathname === "/api/sources") {
      try {
        const result = await env.DB.prepare(
          "SELECT id, source_name, source_type, region, source_url, enabled, last_checked_at, created_at FROM source_registry ORDER BY id"
        ).all();
        return json({ ok: true, sources: result.results || [] });
      } catch (error) {
        console.error("4FU source list failed:", error);
        return json({ ok: false, error: "Unable to list sources" }, 500);
      }
    }

    if (request.method === "POST" && url.pathname === "/api/sources/seed") {
      try {
        let added = 0;
        for (const source of OFFICIAL_SOURCES) {
          const existing = await env.DB.prepare(
            "SELECT id FROM source_registry WHERE source_url = ? LIMIT 1"
          ).bind(source.source_url).first();
          if (existing) continue;

          await env.DB.prepare(
            "INSERT INTO source_registry (source_name, source_type, region, source_url, enabled) VALUES (?, ?, ?, ?, 1)"
          ).bind(source.source_name, source.source_type, source.region, source.source_url).run();
          added++;
        }
        await writeLog(env, "sources.seeded", "Official Free Fire YouTube sources checked.", { added });
        return json({ ok: true, added, message: "Official source registry is ready." });
      } catch (error) {
        console.error("4FU source seed failed:", error);
        return json({ ok: false, error: "Unable to seed sources" }, 500);
      }
    }

    if (request.method === "POST" && url.pathname === "/api/discover") {
      try {
        const result = await pollSources(env);
        return json({ ok: true, discovery: result });
      } catch (error) {
        console.error("4FU discovery failed:", error);
        return json({ ok: false, error: "Discovery failed" }, 500);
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

      let status = "success";
      let details = "Scheduled heartbeat completed.";
      try {
        const discovery = await pollSources(env);
        details = "Heartbeat and source discovery completed. Checked " +
          discovery.checked + " sources; inserted " + discovery.inserted +
          " new items; errors " + discovery.errors.length + ".";
        if (discovery.errors.length) status = "partial";
      } catch (error) {
        status = "failed";
        details = String(error?.message || error).slice(0, 1000);
        console.error("4FU scheduled discovery failed:", error);
      }

      await env.DB.prepare(
        "INSERT INTO automation_runs (job_name, status, started_at, finished_at, details) VALUES (?, ?, ?, ?, ?)"
      ).bind(
        "source-discovery",
        status,
        startedAt,
        new Date().toISOString(),
        details
      ).run();

      await writeLog(env, "cron.discovery", "Scheduled source discovery finished.", {
        cron: controller.cron || null,
        scheduledTime: controller.scheduledTime || null,
        status,
        details,
      });
    })();

    ctx.waitUntil(task);
  },
};
