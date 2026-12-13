import test from "node:test";
import assert from "node:assert/strict";
import { telegramConfiguration, buildTelegramAlertMessage, dispatchTelegramAlerts } from "../src/telegram.js";

test("Telegram live delivery requires both explicit flags", () => {
  assert.equal(telegramConfiguration({ TELEGRAM_ENABLED: "true", TELEGRAM_LIVE_SEND: "false", TELEGRAM_BOT_TOKEN: "x", TELEGRAM_CHAT_IDS: "1" }).enabled, false);
  assert.equal(telegramConfiguration({ TELEGRAM_ENABLED: "true", TELEGRAM_LIVE_SEND: "true", TELEGRAM_BOT_TOKEN: "x", TELEGRAM_CHAT_IDS: "1,2" }).configured, true);
  assert.equal(telegramConfiguration({ TELEGRAM_ENABLED: "true", TELEGRAM_LIVE_SEND: "true", TELEGRAM_BOT_TOKEN: "x" }).configured, false);
});

test("Telegram message is bounded, plain text and omits unsafe source URLs", () => {
  const message = buildTelegramAlertMessage({
    tournament_title: "Cup\nInjected line",
    message: "Registration reminder",
    region: "India",
    event_start_date: "2026-12-20",
    source_url: "javascript:alert(1)"
  });
  assert.match(message, /4FU TOURNAMENT UPDATE/);
  assert.match(message, /Region: India/);
  assert.doesNotMatch(message, /javascript:/);
  assert.ok(message.length <= 3500);
});

test("disabled delivery exits without creating tables or making network calls", async () => {
  let dbCalls = 0;
  const result = await dispatchTelegramAlerts({ TELEGRAM_ENABLED: "false", DB: { prepare() { dbCalls++; throw new Error("must not touch DB"); } } });
  assert.equal(result.skipped, "disabled");
  assert.equal(dbCalls, 0);
});

test("enabled delivery without credentials is safely blocked", async () => {
  const result = await dispatchTelegramAlerts({ TELEGRAM_ENABLED: "true", TELEGRAM_LIVE_SEND: "true", DB: {} });
  assert.equal(result.skipped, "missing_credentials");
  assert.equal(result.ok, false);
});
