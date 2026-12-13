# 4FU Notification & Automation Operations Runbook

This runbook is for the existing notification/tournament implementation on the
`feature/4fu-notification-admin-dashboard` branch. It is deliberately staged:
**do not deploy production, enable live Telegram delivery, or run D1 migrations
against the production database as part of a Preview test.**

## Current deployment boundaries

- Firebase project configured in `.firebaserc`: `fire-united`.
- Firebase Functions codebase added for this work: `firebase-functions`
  (codebase name `functions` in `firebase.json`).
- The repository also has a separate legacy Functions codebase at
  `functions/` (codebase name `default`). Do not deploy that codebase just
  to release the notification work.
- Worker Preview must use the `previews.d1_databases` binding in
  `4fu-automation-worker/wrangler.jsonc`. It points to
  `4fu-automation-pr6-preview-db`. The normal D1 binding points to the
  production database and must not be used for Preview migrations.
- Keep PR #14 draft and unmerged until the complete Preview checklist below
  passes.

## 1. Configure Firebase secrets (server-side only)

Run from the repository root after selecting the intended Firebase project:

```powershell
firebase use fire-united
firebase functions:secrets:set FOUR_FU_ADMIN_EMAILS --project fire-united
firebase functions:secrets:set TELEGRAM_ADMIN_EMAILS --project fire-united
firebase functions:secrets:set WORKER_ADMIN_API_URL --project fire-united
firebase functions:secrets:set WORKER_ADMIN_API_TOKEN --project fire-united
firebase functions:secrets:set TELEGRAM_BOT_TOKEN --project fire-united
firebase functions:secrets:set TELEGRAM_CHAT_IDS --project fire-united
firebase functions:secrets:set TELEGRAM_REGISTRATION_ALERTS_ENABLED --project fire-united
```

Enter values only at the hidden prompts; never paste secret values into chat,
GitHub files, source code, screenshots, or command history.

- `FOUR_FU_ADMIN_EMAILS`: comma-separated exact email allowlist for the 4FU
  notification creator/admin push callable.
- `TELEGRAM_ADMIN_EMAILS`: comma-separated exact, verified-email allowlist for
  the Telegram admin gateway.
- `WORKER_ADMIN_API_URL`: HTTPS base URL of the **Preview Worker**, with no
  trailing slash.
- `WORKER_ADMIN_API_TOKEN`: Preview Worker admin bearer token.
- `TELEGRAM_BOT_TOKEN`: Telegram bot token.
- `TELEGRAM_CHAT_IDS`: comma-separated test chat IDs initially; do not use
  the full production audience during validation.
- `TELEGRAM_REGISTRATION_ALERTS_ENABLED`: set to `false` initially. Change
  to `true` only after the private test-chat validation is explicitly ready.

The Worker must also have its own server-side secrets configured in the
Preview Worker environment. Keep `TELEGRAM_ENABLED` and
`TELEGRAM_LIVE_SEND` false until an administrator intentionally performs a
private test. Both must be true for the Worker Telegram dispatcher to send.
Never place the Worker bearer token or Telegram bot token in browser code.

## 2. Deploy only the notification Functions codebase

After secrets are configured and the intended Firebase project is confirmed,
the narrow deployment command is:

```powershell
firebase deploy --only functions:functions --project fire-united
```

This targets the `functions` codebase sourced from `firebase-functions/`;
it intentionally does not select the legacy `default` codebase. Review the
Firebase CLI deployment plan before confirming. Do not run a blanket
`firebase deploy` command.

This deployment creates/updates the functions in the configured Firebase
project and is therefore a live service change. Do not execute it without
explicit approval from the project owner.

## 3. Preview Worker verification

From `4fu-automation-worker/`, use Wrangler Preview only. Confirm the
displayed Preview D1 database name is
`4fu-automation-pr6-preview-db` before applying any migration. Do not use
`wrangler deploy`, `wrangler d1 migrations apply ...` without the explicit
Preview database name, or any command that targets
`4fu-automation-db`.

Before running the checks below, set `$previewAdminToken` in the same
PowerShell session using your existing secure method. Then, from the
`4fu-automation-worker/` directory, run the bundled read-only smoke test:

```powershell
.\scripts\preview-smoke.ps1 -BaseUrl "https://85744f24-4fu-automation-worker.4fu-freefire.workers.dev"
```

The script reads `$previewAdminToken` from the calling PowerShell scope,
never prints it, checks that unauthenticated protected routes return 401/403,
and checks that the authenticated GET endpoints return valid JSON. It does
not dispatch alerts, queue retries, write records, or run migrations. If a
newer Cloudflare Preview URL is issued for the branch, replace only the
`-BaseUrl` value.

Verify these protected endpoints with a Preview admin token kept in a local
PowerShell variable (never print it):

- `GET /api/telegram/status`
- `GET /api/telegram/deliveries?status=all&limit=20`
- `GET /api/tournaments?limit=20`
- `GET /api/tournament-alerts?limit=20`

Expected unauthenticated behavior: protected API requests return 401/403.
Expected authenticated behavior: JSON response with `ok: true` or the
documented data payload. A successful HTTP response alone does not prove
Telegram delivery.

## 4. End-to-end test order

1. **Authentication:** unverified/non-allowlisted admin is denied; verified
   allowlisted admin can load the Telegram delivery dashboard.
2. **Registration alert:** create one test challenge registration in a
   controlled test environment; verify one Telegram delivery per configured
   test destination and an idempotent delivery record. Confirm no phone,
   email, or free-text personal message appears in the Telegram message.
3. **Tournament lifecycle:** approve one test tournament with explicit
   source-backed dates; run lifecycle sync; verify event and deadline alerts
   are created once, then repeated sync does not duplicate them.
4. **Result alert:** confirm a result through the admin decision flow; verify
   the result alert is queued only after confirmation.
5. **Player inbox:** sign in as a linked test player; verify broadcast and
   own-targeted notifications appear, another player's targeted notification
   does not; mark read/unread and refresh.
6. **Push preference:** turn push off for the test player and verify the
   player's FCM tokens are excluded; turn it on again for the next test.
7. **FCM:** register a real test browser/device, grant notification permission,
   verify a token is stored against the correct player, create one approved
   test push, and inspect the delivery log for sent/partial/failed/skipped.
8. **Retry/idempotency:** retry only a failed Telegram delivery; verify it is
   queued once and does not immediately send until dispatch runs.
9. **Failure handling:** test missing Worker configuration, invalid token,
   no registered FCM tokens, and a disabled Telegram send gate. All must fail
   closed and report a safe status.

## 5. Acceptance criteria before any production release

- PR CI is green on the exact head commit.
- Worker Preview is connected to the Preview D1 database, never production D1.
- Firebase Functions deploy plan contains only the intended `functions`
  codebase and the expected function names.
- Admin allowlists deny unauthorized users.
- Player inbox returns only broadcast or that player's targeted records.
- Read state and preferences remain in each player's own subcollections.
- Duplicate trigger invocations do not create duplicate Telegram/FCM sends.
- Telegram live-send gates are off by default and a private test succeeds
  before enabling any broader destination.
- FCM delivery logs accurately distinguish sent, partial, failed and skipped.
- News/tournament content still requires source/date validation and human
  approval; no automatic publishing is introduced.
- Production Worker, production D1, public Hosting and live audience are not
  changed until separately approved.

## Important operational limitation

GitHub CI validates code and unit tests; it cannot prove Firebase secrets,
Firestore permissions/data, Telegram bot reachability, browser push permission,
or a real device's FCM receipt. Those are runtime checks and must be recorded
from the actual Preview/test environment before calling this system live.
