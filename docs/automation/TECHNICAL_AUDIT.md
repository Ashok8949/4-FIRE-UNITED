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


## 9. Regional discovery source expansion — 24 December 2026

The source registry configuration now includes official YouTube RSS feeds for all six locked coverage regions: India, Global, Indonesia, Brazil, Thailand and Pakistan. It also adds localized Google News queries for Indonesia, Brazil, Thailand and Pakistan, and fixes the previously mojibake-encoded Google News source labels.

Official channel IDs were cross-checked against the channels' public verified profiles before being added:
- Global esports: `UCBT9wRDMPzL-Fp9Fw4DCIVg`
- Indonesia esports: `UCdSYreAjNBPNLowdTShVFtA`
- Brazil official: `UCr4ARxgElIO21GWfIraZezg`
- Thailand official: `UCe5H8YhDjg_441KjjS5qrAg`
- Pakistan esports: `UCPO5tvpB9FcYXnJ0VYwYSNg`

The configured source list is code-only until an authorized admin runs **Seed Free Fire Sources** in the Preview Automation page. Existing source rows are not overwritten or re-enabled by seeding, preserving admin disable choices. Google News sources remain subject to the existing per-source cooldown because earlier Preview observations included 503 responses; the official YouTube feeds provide an independent regional source path.

This update expands configured source coverage; it does not claim that every feed is reachable on every poll or that every item is automatically publishable. All discoveries still pass relevance/freshness checks and remain approval-gated.


## 10. Runtime schema alignment — 24 December 2026

A source-to-schema audit found that the original `0001_initial.sql` bootstrap did not match the active Worker queries. The Worker expects integer-generated IDs and fields such as `discovered_items.description/content_url/published_at`, approval `content/platform/status/approved_by`, draft storage, scheduled-post `approval_id/draft_id/scheduled_at`, and automation-run `job_name/details`. The original bootstrap instead used text IDs and a different column/status vocabulary. This mismatch could prevent source seeding, discovery insertion, approval queueing, scheduling and status reporting on a database initialized only from that bootstrap.

Migration `0002_runtime_schema_alignment.sql` now rebuilds the affected bootstrap tables into the Worker runtime contract, maps old source/item/approval IDs to generated integer IDs, carries forward existing feed/discovery/approval/schedule/run records, creates the missing AI draft and Meta connection/OAuth tables, and restores the runtime indexes. The migration is designed for databases that have applied the repository's original `0001_initial.sql`.

Operational boundary:
- The migration has been committed to the Preview implementation branch only; it has not been applied to any D1 database.
- Before applying it to Preview, inspect the actual Preview D1 schema and `d1_migrations` history. If Preview has already drifted from the repository's original bootstrap or already contains the runtime schema, do not apply this rebuild blindly; prepare a schema-specific forward migration instead.
- Production D1 and the production Worker remain untouched.
- The migration intentionally keeps public publishing disabled; schema alignment does not enable Instagram or Telegram delivery.


## 11. Scheduling idempotency — 24 December 2026

The schedule endpoint previously checked for an existing row and then inserted in a separate statement. Two concurrent admin requests could both pass the check and create duplicate queue entries for the same draft. The Preview schema migration now adds a partial unique index on non-null `scheduled_posts.draft_id`; the endpoint uses `INSERT OR IGNORE` and returns HTTP 409 with the existing queue record when another request already won the insert. This keeps one scheduled-post record per draft without restricting legacy rows whose `draft_id` is null.

A regression test was added for the database constraint and endpoint conflict response. It has not been run yet; consolidated validation remains deferred until implementation is complete.


The migration also carries the legacy Telegram actor ID into the approval content JSON and retains each legacy scheduled row's mapped discovery ID in `legacy_item_id`. These fields preserve audit/linkage information even though the active scheduler now relates posts through approval and draft IDs.


## 12. Local Reel renderer hardening — 24 December 2026

The browser-based FFmpeg Reel renderer had an escaped newline token embedded in executable JavaScript at the soundtrack/size-check boundary. That token was replaced with valid source structure. Original soundtrack generation now runs inside the renderer's error-handling block, and the UI reports encoding completion only after FFmpeg returns successfully.

Multi-clip exports now probe local clip durations and use 350 ms fade crossfades when duration metadata is available and clips are long enough; otherwise they fall back to the existing safe concat path. Video streams are normalized to a common timebase before transitions. Export encoding was improved from ultrafast/CRF 23 to veryfast/CRF 20, and the UI now correctly reports 1080×1920 rather than 720p. Rendering remains local in the browser; no clip is uploaded and no Instagram post is published by the Reel editor.


## 13. Durable Queue execution and PR deployment isolation — 24 December 2026

A runtime audit found that the Worker queued verification work through `env.AUTOMATION_QUEUE`, but the Preview Wrangler configuration exposed only `MANUAL_AUTOMATION_QUEUE`; the Queue consumer also acknowledged all non-manual messages without processing them. This meant the intended asynchronous verification → AI-draft chain was not actually connected.

Migration `0003_durable_automation_queue.sql` now creates `automation_jobs` and `automation_locks`, including bounded attempts, available-at scheduling, queue delivery timestamps, renewable lease tokens and expiry indexes. The Preview and PR safety-preview Wrangler environments bind `AUTOMATION_QUEUE` and `MANUAL_AUTOMATION_QUEUE` to the existing Preview Queue. The Queue consumer now atomically leases `news_verify_batch` and `ai_draft_batch` jobs, persists completion, chains verification to draft work, and records retry/dead-letter state in D1. Failed durable jobs are re-dispatched by the scheduled pipeline when their backoff expires; duplicate Queue deliveries cannot acquire an already-owned or completed job.

A second schedule path—the one-click source approval flow—also used a plain INSERT. It now uses the same atomic insert-or-ignore guard as the other scheduling paths and returns the existing scheduled record when a concurrent request wins.

Legacy `publishing` rows are now migrated to failed/manual-review state instead of remaining permanently stuck without a lock timestamp. Their unknown publication outcome is preserved in `platform_response`; they must be checked on Instagram before any manual retry.

Cloudflare's PR status previously showed its configured deployment target as the production-named Worker while the build was still pending. To prevent a PR build from binding to production resources, the Wrangler `production` environment in this branch has been redirected to a separately named safety-preview Worker and the Preview D1 database. The actual production Worker and production D1 configuration are not present in this PR environment. Instagram and Telegram delivery remain disabled. The Preview audit script now also inspects automation job/lock and source-poll state tables.


Publishing boundary: draft generation can target Instagram, Facebook, YouTube Shorts, X and Telegram, but this Worker currently has an implemented and connected official publisher only for Instagram. The manual schedule endpoint now rejects other platform drafts with HTTP 409 and an explicit `draft_only` state rather than creating scheduled rows that the Instagram-only scheduler would never process. Facebook Pages, YouTube Shorts, X and Telegram publishing require their own official account authorization, platform-specific publisher, and end-to-end verification before they can be scheduled or enabled.
