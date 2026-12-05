# DiwaliVerse 2026

A standalone, mobile-first Diwali celebration experience inside the 4 FIRE UNITED Firebase Hosting repository.

## Open locally

Because the main Firebase Hosting root is the repository root, the page is available at:

- Local static server: `/diwaliverse/`
- Firebase Hosting after a separate approved deployment: `https://fire-united.web.app/diwaliverse/`

For a quick local preview, open `index.html` in a modern browser or run a local static server from the repository root. In VS Code, open `diwaliverse/index.html` with Live Server.

Run the dependency-free checks from the repository root:

```powershell
node --check .\diwaliverse\assets\diwaliverse.js
node --test .\diwaliverse\tests\smoke.test.mjs
```

## Current milestone: frontend preview

Implemented:
- Premium dark, warm-gold visual direction with responsive layouts.
- Accessible navigation, skip link, visible focus states and reduced-motion support.
- Local diya interaction with a personal visit counter and decorative spark burst.
- Wish composer preview that stays in the current browser.
- Browser-side greeting-card canvas with three palettes and PNG download.
- Share invitation using Web Share API with a clipboard fallback.

Not connected yet:
- The diya counter is not shared across visitors.
- Wish previews are not submitted or published.
- No city map, account system, analytics or live dashboard is connected.
- Sample wishes are illustrative content, not real community submissions.

These limits are stated in the UI. No names or wish text are sent to a server in this milestone.

## Current backend preparation

- Added pure payload validators for anonymous diya state-code submissions and bounded wishes.
- Added unit tests for input normalization, state-code validation, control characters, idempotency keys, message limits and safe text rendering.
- These validators are not wired into the Worker; submissions still remain local-only until the backend is implemented and verified.
- See [backend contract](backend/README.md) for route, data, security and verification requirements.

Run both test suites from the repository root:

```powershell
node --test .\\diwaliverse\\tests\\smoke.test.mjs .\\diwaliverse\\tests\\validation.test.mjs
```

## Next engineering milestones

1. Add isolated `/diwali/*` routes to the existing Cloudflare Worker in `4fu-freefire-backend/src/index.js`; do not change existing PRO, Free Fire or YouTube routes.
2. Reuse the existing Worker-to-Firestore service-account pattern only after reviewing its exact permissions and secrets. Do not expose service-account credentials to the browser.
3. Add server-side validation, rate limiting, idempotency and moderation before enabling public wishes.
4. Add a low-cost aggregate counter and bounded public reads; do not create an unbounded real-time listener.
5. Add automated Worker tests and manual mobile/accessibility checks before deployment.


## Free-tier design assumptions (checked 21 Nov 2026)

- Cloudflare Workers Free currently includes 100,000 Worker requests per day and 10 ms CPU time per invocation. Static assets should stay on Firebase Hosting; only dynamic Diwali API calls should invoke the Worker.
- Cloud Firestore Standard currently lists 1 GiB stored data, 50,000 document reads/day, 20,000 writes/day, 20,000 deletes/day and 10 GiB/month outbound transfer in its free quota. The free quota applies to one database per project.
- The existing Worker has a KV namespace named `PROFILE_CACHE`. Workers KV Free currently allows 100,000 reads/day but only 1,000 writes/day, so it must not be used as the per-diya event store or high-volume wish database.
- Prefer bounded Firestore reads and a small aggregate document; avoid one live listener per visitor. Enforce request limits and moderation before accepting public writes.

Official references:
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare Workers KV pricing](https://developers.cloudflare.com/kv/platform/pricing/)
- [Cloud Firestore pricing and free quota](https://firebase.google.com/docs/firestore/pricing)

These are planning figures, not a promise that the launch will remain free at any traffic level. Re-check provider dashboards before enabling public writes.

## Safety and cost

- This folder is static and adds no new hosting service or dependency.
- The frontend does not write to Firestore and does not require a Firebase client config.
- Public write endpoints must be protected against spam, duplicate submissions and cost exhaustion before they are enabled.
- Cloudflare and Firebase free-tier quotas can change. Verify current limits in provider dashboards before launch; a free tier is not a guarantee of zero cost if usage exceeds included quotas.
- No Firebase Hosting or Worker deployment is performed by this change.
