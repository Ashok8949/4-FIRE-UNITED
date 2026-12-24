# 4FU Automation V1 — Implementation Baseline

Status: LOCKED SCOPE / AUDIT IN PROGRESS  
Working branch: `feature/4fu-automation-v1`  
Production branch: `main` (not modified)

## Locked scope

Build a 24/7 cloud-based, free-first automation system for 4 FIRE UNITED. Preserve all current website features. Public content generated or discovered by automation must remain pending until an authorized admin approves it in Telegram or the admin centre. Never enable paid billing or paid services without explicit owner approval.

Coverage: India, Global, Indonesia, Brazil, Thailand and Pakistan.

Modules:
- Player registration, tournament registration/updates/reminders/results
- Free Fire news and official channel/tournament discovery
- Gameplay clip promotion and announcements
- Contact messages and join-application alerts
- AI-assisted captions, summaries and announcement drafts
- Scheduled publishing through supported official APIs (YouTube, Instagram, Facebook, Telegram, X where eligible)
- Telegram admin alerts, approval/rejection/edit/schedule actions
- Admin Automation Centre, activity logs, failure tracking and bounded retries

## Repository audit — observed facts

1. Public repository: `Ashok8949/4-FIRE-UNITED`; default branch `main`.
2. Firebase project alias in `.firebaserc`: `fire-united`.
3. Firebase Hosting serves repository root (`public: "."`).
4. `firebase.json` declares two Functions codebases:
   - codebase `default`, source `functions`
   - codebase `functions`, source `firebase-functions`
   Both must be preserved until deployment ownership and deployed exports are confirmed.
5. `functions/index.js` currently exports HTTP functions including `createPlayerAccount` and `getFreeFirePlayer`.
6. `firebase-functions/index.js` currently exports Firestore-triggered `sendPushNotification`, plus Pro payment exports. This existing notification/payment behavior must not be overwritten.
7. Existing Firestore collection names observed in current frontend/functions include:
   - `players`
   - `notifications`
   - `tournaments`
   - `joinApplications`
   - `contactMessages`
   - `fcmTokens`
8. Existing admin pages and JS already manage players, tournaments, clips, announcements, applications and messages. Integrations should hook into existing write paths and preserve their data shapes.
9. Existing Cloudflare Worker project exists at `4fu-freefire-backend/`, with Worker entry `src/index.js`, KV binding `PROFILE_CACHE`, and an hourly Cron trigger. It is currently a Free Fire profile/backend service; do not repurpose or replace it.
10. No Firestore rules or indexes file was found in the repository tree during this audit. This does not prove none exist in the Firebase console; rules/indexes must be checked before deployment.
11. Existing media upload paths use Cloudinary unsigned preset `4fu_clips`; this is not to be changed as part of the automation foundation.
12. Current root package has no meaningful automated test command. Each new component needs its own tests.

## Architecture decisions

- Add a separate Cloudflare Worker project for automation; keep `4fu-freefire-backend` dedicated to its current purpose.
- Use Cloudflare D1 for automation state, deduplication, approval queue, scheduled jobs and delivery logs.
- Use Cron Triggers and Queues where available within free-tier limits.
- Use Telegram Bot API for admin approvals and alerts.
- Use YouTube Data API / public channel feeds for discovery; prefer channel uploads playlist monitoring over broad search polling.
- Keep Firebase integration behind a server-side authenticated endpoint. Never place service-account credentials, Telegram bot tokens, API secrets or signing secrets in browser JavaScript or committed files.
- Existing Firebase Functions codebases require deployment/billing review before any change. Do not deploy or enable billing automatically.
- All social publishing must use supported official APIs and platform permissions. Unsupported actions must be reported as unavailable rather than automated through prohibited or fragile workarounds.
- AI must not invent dates, prize pools, teams, results or sources. Missing facts remain unknown/TBA and source URLs are retained.
- Every externally published item requires an approval record and an idempotency key.

## Immediate safety gates before implementation

- Confirm Firestore rules and indexes from the Firebase project/console or exported config.
- Confirm which Firebase Functions codebase(s) are actually deployed and whether any depend on paid Blaze billing.
- Confirm the Telegram admin numeric user ID and bot token setup later through secure secrets configuration; never ask to commit secrets.
- Confirm Cloudflare account has Workers/D1 access and review free-tier limits before enabling schedules.
- Create a backup before any production schema or frontend changes.

## Phase order

1. Repository and Firebase deployment audit (current phase).
2. Separate automation Worker + D1 schema + local tests.
3. Telegram webhook, admin allowlist and approval state machine.
4. Firebase event integration for players, tournaments, clips, announcements, messages and applications.
5. News and official tournament discovery.
6. AI drafting and content normalization.
7. Official social API integrations and scheduled publishing.
8. Admin Automation Centre, monitoring, retry policies, security review and staged deployment.

## Change policy

Do not modify `main` directly. Work on `feature/4fu-automation-v1`, keep commits focused, and use a pull request for review. Do not change existing production functions, Firestore rules, or live website behavior until the relevant configuration has been inspected and a safe migration is prepared.
