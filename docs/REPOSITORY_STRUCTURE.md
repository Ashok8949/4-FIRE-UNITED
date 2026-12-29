# Repository Structure & Development Guide

This document is the source of truth for where 4FU code belongs and which deployment target owns it.

## Repository layout

| Path | Responsibility | Deploy target |
|---|---|---|
| Root HTML files | Public website pages and stable public URLs | Firebase Hosting |
| `admin/` | Admin CMS, automation dashboard and admin browser scripts | Firebase Hosting |
| `CSS/`, `js/`, `images/`, `players/`, `data/`, `audio/` | Existing website styles, client scripts, assets and static data | Firebase Hosting |
| `4fu-automation-worker/` | News discovery, AI verification/drafts, approvals, scheduling, publishing orchestration, Telegram delivery, D1 migrations and tests | Cloudflare preview Worker `4fu-preview-automation-worker` (`--env previews`); the separate live `4fu-automation-worker` is not configured in this repo |
| `4fu-freefire-backend/` | Separate Free Fire API/backend Worker | Cloudflare Worker `4fu-freefire-backend` |
| `firebase-functions/` | Current Firebase Functions codebase configured as `functions` | Firebase Functions |
| `functions/` | Legacy/default Firebase Functions codebase; keep separate until migration is audited | Firebase Functions |
| `android-console-api/` | Android publishing/API helper | Local/Android tooling |
| `app/` | Android app assets and packaged app files | Android distribution |
| `docs/` | Architecture, audits, runbooks and operational documentation | Not deployed |
| `.github/workflows/` | CI workflows and automated checks | GitHub Actions |

## Non-negotiable path and deployment boundaries

1. Firebase Hosting currently uses `public: "."`. Root paths are production URLs. Do not move website files into a new `website/` directory or change the Hosting public directory without a dedicated migration that preserves every existing URL.
2. `4fu-automation-worker` and `4fu-freefire-backend` are different Cloudflare Workers. Do not combine their Wrangler configs or deploy commands.
3. `functions/` and `firebase-functions/` are separately configured Firebase Functions codebases. Do not delete either until imports, deployed functions and Firebase configuration have been reconciled.
4. The default (top-level) Wrangler target and the `previews` environment both point at the preview Worker and preview D1 database; the `production` environment is also redirected to an isolated safety-preview Worker. The actual live production Worker/D1 configuration is not in this repo, so do not treat any environment here as production.
5. Preview automation must be deployed explicitly with `--env previews`. The owner authorized approve-to-live Instagram publishing on the canonical preview Worker (both Instagram flags `true` in the top-level/previews targets) after verifying @4fireunitedofficial is connected; Telegram live delivery and the production safety-preview target remain disabled (`false`).
6. Never commit API tokens, OAuth secrets, private keys, `.env` files or Wrangler local state.

## Automation Worker commands

Run commands from `4fu-automation-worker/`.

```bash
npm ci --ignore-scripts --no-audit --no-fund
node --check src/index.js
node --test tests/*.test.mjs
npx --yes wrangler@4 deploy --env previews --dry-run
```

The dry-run command is a configuration/build check only. A real preview deploy must be a separate, explicit operation and must use `--env previews` so the deployed variables match the preview environment (a bare deploy uses the top-level target and can drift from it). GitHub Actions deploys the preview Worker and Firebase Hosting from `main` when `admin/**`, `4fu-automation-worker/**`, `js/live-newsroom.js`, `js/tournaments.js`, `firebase.json`, or the deploy workflow changes.

## Firebase Hosting

Run Firebase Hosting commands from the repository root. Hosting currently serves the root directory, so review the staged file list before deploying. A Hosting-only deploy does not deploy the Cloudflare Worker.

## Branch policy

- `main` is the intended stable integration branch.
- `integration/4fu-unified-2026-12-24` is the consolidation branch for the audited 4FU automation/admin changes. Its pull request is #16 and targets `main`; it must pass the unified CI workflow and final diff review before merge.
- The `feature/4fu-*` branches are retained as historical source branches because each still contains commits not reachable from the consolidation branch. Do not delete them until unique commits and files are individually reconciled.
- `feature/diwaliverse-public-experience` is an independent feature line and must remain separate from 4FU automation consolidation.
- Use short-lived branches named `feature/<area>-<change>`, `fix/<area>-<issue>`, or `docs/<topic>`. Merge through pull requests after checks pass.

## Cleanup policy

Cleanup is intentionally incremental:
1. Document ownership and deployment boundaries first.
2. Consolidate and test code on an integration branch.
3. Reconcile divergent history and review the pull request diff.
4. Promote validated code to `main`.
5. Only then archive obsolete branches.
6. Reorganize physical folders only when URL, import, build, and deployment references have been mapped and tested.

No source directories are moved by this guide. It is designed to make the repository understandable without breaking the live site or deployed services.
