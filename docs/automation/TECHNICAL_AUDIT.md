# 4FU Automation — Technical Audit

Audit baseline: 2026-12-12
Target branch: feature/4fu-automation-v1
Production branch: main (not modified by this implementation)

## Verified repository facts

- Repository: Ashok8949/4-FIRE-UNITED
- Default branch: main
- Firebase project alias in .firebaserc: fire-united
- Firebase Hosting serves the repository root (firebase.json: hosting.public = ".").
- firebase.json declares two Functions codebases:
  - source "functions", codebase "default", Node.js 22 package.
  - source "firebase-functions", codebase "functions", Node.js 24 package.
- Existing Firestore-triggered notification logic and Pro payment exports are in firebase-functions/index.js.
- Existing HTTPS functions including createPlayerAccount and getFreeFirePlayer are in functions/index.js.
- Existing Cloudflare Worker already exists at 4fu-freefire-backend. It has its own Wrangler config, KV binding PROFILE_CACHE, and an hourly cron trigger.
- The existing Cloudflare Worker handles Free Fire player/profile and asset API functionality. It must not be overwritten or repurposed.
- Existing admin dashboard is admin/dashboard.html and already contains a 4FU Command Center section.
- No Firestore rules file was confirmed from the inspected root/configuration. Rules must be located and reviewed before changing Firestore access.
- Existing 4FU backend contains third-party integrations and secret names; credentials must never be copied into frontend files or committed.

## Architecture decision

Create a separate Worker in 4fu-automation-worker. Do not modify 4fu-freefire-backend or either Firebase Functions codebase in the foundation phase.

The new Worker starts with:
- a public, non-sensitive /health route;
- an authenticated /api/status route;
- a 15-minute scheduled heartbeat;
- D1 schema for runs, source registry, discovered content, approvals, scheduled posts and activity logs.

The D1 database is not created or bound yet. The placeholder database_id in wrangler.jsonc must be replaced with the ID returned by Cloudflare after the user creates the database.

## Not yet verified / requires account-side configuration

- Cloudflare account access, Workers plan and D1 availability.
- Whether Firebase project currently requires Blaze billing for any planned backend deployment.
- Telegram bot token and authorized admin Telegram numeric ID.
- YouTube Data API key and selected official channel list.
- Social platform app permissions and account eligibility.
- Actual Firestore security rules and deployed collection schemas.
- Whether the current live website reads content from Firestore or local JSON for each feature.

## Safety and rollout

- No production deployment has been performed.
- No live Firebase data has been read or modified.
- No secrets have been added.
- No paid plan or billing setting has been enabled.
- All public content must remain pending until an authenticated admin approval is recorded.
