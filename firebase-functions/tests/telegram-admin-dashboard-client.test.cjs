const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const scriptPath = path.join(__dirname, "../../admin/js/telegram-deliveries.js");
const htmlPath = path.join(__dirname, "../../admin/telegram-deliveries.html");
const script = fs.readFileSync(scriptPath, "utf8");
const html = fs.readFileSync(htmlPath, "utf8");

test("Telegram admin browser uses Firebase callable gateway, not direct Worker access", () => {
  assert.match(script, /httpsCallable\(["']telegramAdminGateway["']\)/);
  assert.match(script, /functions\(["']asia-south1["']\)/);
  assert.doesNotMatch(script, /fetch\s*\(/);
  assert.doesNotMatch(script, /ADMIN_API_TOKEN|WORKER_ADMIN_API_TOKEN|TELEGRAM_BOT_TOKEN/);
  assert.doesNotMatch(html, /ADMIN_API_TOKEN|WORKER_ADMIN_API_TOKEN|TELEGRAM_BOT_TOKEN/);
});

test("Telegram admin page loads Firebase Functions SDK before its gateway client", () => {
  const sdk = html.indexOf("firebase-functions-compat.js");
  const client = html.indexOf("js/telegram-deliveries.js");
  assert.ok(sdk >= 0, "Firebase Functions compat SDK must be included");
  assert.ok(client > sdk, "gateway client must load after Firebase Functions SDK");
});

test("manual dispatch requires a visible confirmation before calling the gateway", () => {
  const confirmAt = script.indexOf("confirm(\"Dispatch all currently due, approved Telegram alerts?");
  const dispatchAt = script.indexOf('callGateway({action:"dispatch",confirm:true})');
  assert.ok(confirmAt >= 0, "dispatch confirmation prompt must exist");
  assert.ok(dispatchAt > confirmAt, "dispatch gateway call must occur after confirmation");
});

test("failed-delivery retry is confirmation-gated and does not dispatch immediately", () => {
  assert.match(script, /confirm\("Queue this failed delivery for retry\? This does not send immediately\."/);
  assert.match(script, /callGateway\(\{action:"retry",deliveryId:id\}\)/);
  assert.doesNotMatch(script, /action:"retry"[^\n]*action:"dispatch"/);
});

test("Firebase callable binds all gateway secrets server-side and delegates to tested handler", () => {
  const indexPath = path.join(__dirname, "../index.js");
  const indexSource = fs.readFileSync(indexPath, "utf8");
  assert.match(indexSource, /exports\.telegramAdminGateway\s*=\s*onCall\(/);
  assert.match(indexSource, /secrets:\s*\[TELEGRAM_ADMIN_EMAILS,\s*WORKER_ADMIN_API_URL,\s*WORKER_ADMIN_API_TOKEN\]/);
  assert.match(indexSource, /createTelegramAdminGatewayHandler\(/);
  assert.match(indexSource, /getToken:\s*\(\)\s*=>\s*WORKER_ADMIN_API_TOKEN\.value\(\)/);
  assert.doesNotMatch(indexSource, /WORKER_ADMIN_API_TOKEN\.value\(\)[^\n]*return/);
});
