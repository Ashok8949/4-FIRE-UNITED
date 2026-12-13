# Telegram Admin Gateway Setup

The admin page calls the Firebase callable function `telegramAdminGateway`. The Worker bearer token is never sent to the browser.

Before deploying the Firebase Functions code, configure these Firebase secrets in the `fire-united` project:

- `TELEGRAM_ADMIN_EMAILS`: comma-separated exact email addresses permitted to use the gateway. Use verified Firebase Auth accounts only. Do not use a wildcard or a user-editable Firestore role field.
- `WORKER_ADMIN_API_URL`: HTTPS base URL of the intended 4FU automation Worker environment.
- `WORKER_ADMIN_API_TOKEN`: the matching Worker `ADMIN_API_TOKEN` value.

The callable fails closed for users outside the allowlist and if the Worker URL/token is missing. Use the Preview Worker URL and a Preview token for preview testing; use the production URL/token only after separately approving a production rollout. Never put these values in HTML, JavaScript, GitHub commits, or chat.

The dashboard supports status/list, queueing retry for failed Worker deliveries, and an explicitly confirmed dispatch request. Dispatch can send real Telegram messages, but the Worker independently requires both `TELEGRAM_ENABLED=true` and `TELEGRAM_LIVE_SEND=true`. A queued retry does not send immediately.

No secrets are configured and no Firebase Functions deployment is performed by this change.
