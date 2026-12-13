const MAX_ALERTS_PER_RUN = 20;
const MAX_MESSAGE_LENGTH = 3500;

export function telegramConfiguration(env) {
  const enabled = env.TELEGRAM_ENABLED === "true" && env.TELEGRAM_LIVE_SEND === "true";
  const token = typeof env.TELEGRAM_BOT_TOKEN === "string" ? env.TELEGRAM_BOT_TOKEN.trim() : "";
  const chatIds = String(env.TELEGRAM_CHAT_IDS || "").split(",").map(x => x.trim()).filter(Boolean);
  return {
    enabled,
    configured: Boolean(token && chatIds.length),
    chatCount: chatIds.length,
    reason: !enabled ? "disabled" : !token || !chatIds.length ? "missing_credentials" : "ready"
  };
}

export function buildTelegramAlertMessage(alert) {
  const title = String(alert.tournament_title || "Tournament").replace(/[\u0000-\u001f]/g, " ").slice(0, 250);
  const message = String(alert.message || "Tournament reminder").replace(/[\u0000-\u001f]/g, " ").slice(0, 1000);
  const region = String(alert.region || "Global").replace(/[\u0000-\u001f]/g, " ").slice(0, 80);
  const date = String(alert.event_start_date || "Date to be confirmed").slice(0, 30);
  const source = typeof alert.source_url === "string" && /^https:\/\//i.test(alert.source_url) ? alert.source_url.slice(0, 500) : "";
  return ["4FU TOURNAMENT UPDATE", title, message, "Region: " + region, "Event date: " + date, source ? "Source: " + source : ""]
    .filter(Boolean).join("\n").slice(0, MAX_MESSAGE_LENGTH);
}

async function ensureDeliveryTable(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS telegram_alert_deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, alert_id INTEGER NOT NULL, destination_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')), attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT, telegram_message_id TEXT, last_error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(alert_id,destination_hash))").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_telegram_delivery_retry ON telegram_alert_deliveries(status,next_attempt_at)").run();
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

function retryDelay(attempts) {
  return Math.min(6 * 60 * 60, 60 * (2 ** Math.max(0, Math.min(attempts - 1, 8))));
}

export async function getTelegramStatus(env) {
  await ensureDeliveryTable(env);
  const config = telegramConfiguration(env);
  const stats = await env.DB.prepare("SELECT status, COUNT(*) AS total FROM telegram_alert_deliveries GROUP BY status").all();
  return { ...config, deliveries: Object.fromEntries((stats.results || []).map(x => [x.status, Number(x.total)])) };
}

export async function dispatchTelegramAlerts(env, options = {}) {
  const config = telegramConfiguration(env);
  if (!config.enabled) return { ok: true, sent: 0, skipped: "disabled" };
  if (!config.configured) return { ok: false, sent: 0, skipped: "missing_credentials" };
  await ensureDeliveryTable(env);
  const now = new Date().toISOString();
  const requested = Number(options.limit || MAX_ALERTS_PER_RUN);
  const limit = Math.max(1, Math.min(MAX_ALERTS_PER_RUN, Number.isFinite(requested) ? Math.floor(requested) : MAX_ALERTS_PER_RUN));
  const rows = await env.DB.prepare(
    "SELECT ta.id AS alert_id, ta.message, ta.alert_type, ta.due_at, te.title AS tournament_title, te.region, te.event_start_date, te.source_url FROM tournament_alerts ta JOIN tournament_events te ON te.id=ta.event_id WHERE ta.status='pending' AND ta.due_at<=? AND te.approval_status='approved' AND te.recommendation!='reject' ORDER BY ta.due_at ASC LIMIT ?"
  ).bind(now, limit).all();
  let sent = 0, failed = 0, skipped = 0;
  for (const alert of rows.results || []) {
    const text = buildTelegramAlertMessage(alert);
    for (const chatId of String(env.TELEGRAM_CHAT_IDS).split(",").map(x => x.trim()).filter(Boolean)) {
      const destinationHash = await sha256(chatId);
      const createdAt = new Date().toISOString();
      await env.DB.prepare("INSERT INTO telegram_alert_deliveries (alert_id,destination_hash,status,attempts,next_attempt_at,created_at,updated_at) VALUES (?,?,'pending',0,?,?,?) ON CONFLICT(alert_id,destination_hash) DO NOTHING")
        .bind(alert.alert_id, destinationHash, createdAt, createdAt, createdAt).run();
      const delivery = await env.DB.prepare("SELECT id,status,attempts,next_attempt_at FROM telegram_alert_deliveries WHERE alert_id=? AND destination_hash=? LIMIT 1")
        .bind(alert.alert_id, destinationHash).first();
      if (!delivery || delivery.status === "sent" || (delivery.next_attempt_at && delivery.next_attempt_at > createdAt)) { skipped++; continue; }
      const attempt = Number(delivery.attempts || 0) + 1;
      try {
        const response = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.ok !== true) {
          const status = response.status >= 400 && response.status < 500 ? "failed" : "pending";
          const next = status === "pending" ? new Date(Date.now() + retryDelay(attempt) * 1000).toISOString() : null;
          await env.DB.prepare("UPDATE telegram_alert_deliveries SET status=?,attempts=?,next_attempt_at=?,last_error=?,updated_at=? WHERE id=?")
            .bind(status, attempt, next, "Telegram API rejected delivery (HTTP " + response.status + ")", new Date().toISOString(), delivery.id).run();
          failed++;
          continue;
        }
        await env.DB.prepare("UPDATE telegram_alert_deliveries SET status='sent',attempts=?,next_attempt_at=NULL,telegram_message_id=?,last_error=NULL,updated_at=? WHERE id=?")
          .bind(attempt, String(payload.result?.message_id || ""), new Date().toISOString(), delivery.id).run();
        sent++;
      } catch {
        const next = new Date(Date.now() + retryDelay(attempt) * 1000).toISOString();
        await env.DB.prepare("UPDATE telegram_alert_deliveries SET status='pending',attempts=?,next_attempt_at=?,last_error='Network error',updated_at=? WHERE id=?")
          .bind(attempt, next, new Date().toISOString(), delivery.id).run();
        failed++;
      }
    }
  }
  return { ok: true, considered: rows.results?.length || 0, sent, failed, skipped };
}
