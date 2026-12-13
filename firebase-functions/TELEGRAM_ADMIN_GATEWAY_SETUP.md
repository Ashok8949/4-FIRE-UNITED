# Telegram Admin Gateway Setup

The admin page calls the Firebase callable function `telegramAdminGateway`. Admin push creation calls `createAdminPushNotification` and is protected by a separate `FOUR_FU_ADMIN_EMAILS` allowlist. The Worker bearer token is never sent to the browser.

Before deploying the Firebase Functions code, configure these Firebase secrets in the `fire-united` project:

- `TELEGRAM_ADMIN_EMAILS`: comma-separated exact email addresses permitted to use the Telegram Worker gateway. Use verified Firebase Auth accounts only. Do not use a wildcard or a user-editable Firestore role field.
- `FOUR_FU_ADMIN_EMAILS`: comma-separated exact verified Firebase Auth email addresses permitted to create push notifications from the Admin Panel. Keep this allowlist server-side; do not use a wildcard.
- `WORKER_ADMIN_API_URL`: HTTPS base URL of the intended 4FU automation Worker environment.
- `WORKER_ADMIN_API_TOKEN`: the matching Worker `ADMIN_API_TOKEN` value.

The callable fails closed for users outside the allowlist and if the Worker URL/token is missing. Use the Preview Worker URL and a Preview token for preview testing; use the production URL/token only after separately approving a production rollout. Never put these values in HTML, JavaScript, GitHub commits, or chat.

The dashboard supports status/list, queueing retry for failed Worker deliveries, and an explicitly confirmed dispatch request. Dispatch can send real Telegram messages, but the Worker independently requires both `TELEGRAM_ENABLED=true` and `TELEGRAM_LIVE_SEND=true`. A queued retry does not send immediately.

No secrets are configured and no Firebase Functions deployment is performed by this change.


For the full staged deployment, Preview verification, and end-to-end acceptance checklist, see [OPERATIONS.md](./OPERATIONS.md). The deployment guide intentionally separates Preview validation from any production rollout.
