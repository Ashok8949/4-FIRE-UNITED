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

module.exports = {MAX_FCM_MULTICAST_TOKENS, chunkTokens, summarizeFcmResponses};
