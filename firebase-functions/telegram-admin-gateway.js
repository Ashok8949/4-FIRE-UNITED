const VALID_STATUSES = new Set(["all", "pending", "sent", "failed"]);

function isAllowedTelegramAdmin(auth, allowlist) {
  if (!auth || !auth.uid || auth.token?.email_verified !== true) return false;
  const email = String(auth.token.email || "").trim().toLowerCase();
  if (!email) return false;
  const allowed = String(allowlist || "").split(",")
      .map((value) => value.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(email);
}

function buildTelegramAdminRequest(input) {
  const data = input && typeof input === "object" ? input : {};
  const action = String(data.action || "");
  if (action === "status") return {method: "GET", path: "/api/telegram/status"};
  if (action === "list") {
    const status = VALID_STATUSES.has(data.status) ? data.status : "all";
    const requested = Number(data.limit || 100);
    const limit = Math.max(1, Math.min(100, Number.isFinite(requested) ? Math.floor(requested) : 100));
    return {method: "GET", path: "/api/telegram/deliveries?status=" + encodeURIComponent(status) + "&limit=" + limit};
  }
  if (action === "retry") {
    const id = Number(data.deliveryId);
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error("invalid-delivery-id");
    return {method: "POST", path: "/api/telegram/deliveries/" + id + "/retry"};
  }
  if (action === "dispatch") {
    if (data.confirm !== true) throw new Error("dispatch-confirmation-required");
    return {method: "POST", path: "/api/telegram/dispatch"};
  }
  throw new Error("unsupported-action");
}

module.exports = {isAllowedTelegramAdmin, buildTelegramAdminRequest};
