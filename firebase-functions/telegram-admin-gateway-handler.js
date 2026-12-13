const {isAllowedTelegramAdmin, buildTelegramAdminRequest} = require("./telegram-admin-gateway");

/**
 * Builds the callable handler with injectable secrets and fetch for deterministic
 * integration tests. Production supplies Firebase secrets and global fetch.
 * @return {Function} Firebase callable request handler.
 */
function createTelegramAdminGatewayHandler({getAllowlist, getBaseUrl, getToken, fetchImpl = fetch, HttpsError}) {
  return async function telegramAdminGatewayHandler(request) {
    if (!isAllowedTelegramAdmin(request.auth, getAllowlist())) {
      throw new HttpsError("permission-denied", "Administrator access is required.");
    }

    let operation;
    try {
      operation = buildTelegramAdminRequest(request.data);
    } catch (error) {
      const code = error.message === "dispatch-confirmation-required" ? "failed-precondition" : "invalid-argument";
      throw new HttpsError(code, "Invalid Telegram administration request.");
    }

    let baseUrl = String(getBaseUrl() || "").trim();
    while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
    const token = String(getToken() || "").trim();
    let parsedBaseUrl;
    try {
      parsedBaseUrl = new URL(baseUrl);
    } catch (_) {
      parsedBaseUrl = null;
    }
    if (!parsedBaseUrl || parsedBaseUrl.protocol !== "https:" || !token) {
      throw new HttpsError("failed-precondition", "Telegram admin gateway is not configured.");
    }

    let response;
    try {
      response = await fetchImpl(baseUrl + operation.path, {
        method: operation.method,
        headers: {Authorization: "Bearer " + token, "content-type": "application/json"},
        ...(operation.method === "POST" ? {body: "{}"} : {}),
        signal: AbortSignal.timeout(12000),
      });
    } catch (error) {
      throw new HttpsError("unavailable", "Telegram service is temporarily unavailable.");
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok === false) {
      const status = response.status === 404 ? "not-found" : response.status === 409 ? "failed-precondition" : response.status === 401 || response.status === 403 ? "permission-denied" : "unavailable";
      throw new HttpsError(status, String(payload.error || "Telegram operation failed.").slice(0, 180));
    }
    return payload;
  };
}

module.exports = {createTelegramAdminGatewayHandler};
