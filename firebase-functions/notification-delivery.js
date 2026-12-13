const MAX_FCM_MULTICAST_TOKENS = 500;

function chunkTokens(tokens, size = MAX_FCM_MULTICAST_TOKENS) {
  const safeSize = Number.isInteger(size) && size > 0 ? Math.min(size, MAX_FCM_MULTICAST_TOKENS) : MAX_FCM_MULTICAST_TOKENS;
  const chunks = [];
  for (let index = 0; index < tokens.length; index += safeSize) chunks.push(tokens.slice(index, index + safeSize));
  return chunks;
}

function summarizeFcmResponses(responses) {
  let successCount = 0;
  let failureCount = 0;
  const errorCodes = {};
  for (const response of responses || []) {
    if (response && response.success) {
      successCount++;
    } else {
      failureCount++;
      const code = String(response?.error?.code || "messaging/unknown-error").slice(0, 100);
      errorCodes[code] = (errorCodes[code] || 0) + 1;
    }
  }
  const attemptedCount = successCount + failureCount;
  return {
    provider: "firebase_fcm",
    status: attemptedCount === 0 ? "skipped" : failureCount === 0 ? "sent" : successCount === 0 ? "failed" : "partial",
    attemptedCount,
    successCount,
    failureCount,
    errorCodes,
  };
}

function validateAdminPushInput(input) {
  const data = input && typeof input === "object" ? input : {};
  const clean = (value, limit) => Array.from(String(value || ""))
      .map((character) => {
        const code = character.charCodeAt(0);
        return code < 32 || code === 127 ? " " : character;
      }).join("").trim().slice(0, limit);
  const title = clean(data.title, 100);
  const message = clean(data.message, 500);
  const link = String(data.link || "/player-dashboard.html").trim();
  if (!title) throw new Error("title-required");
  if (!message) throw new Error("message-required");
  if (!link.startsWith("/") || link.startsWith("//") ||
      link.includes("\\") || link.includes("\n") || link.includes("\r")) {
    throw new Error("invalid-link");
  }
  return {title, message, link, target: "ALL"};
}

module.exports = {MAX_FCM_MULTICAST_TOKENS, chunkTokens, summarizeFcmResponses, validateAdminPushInput};
