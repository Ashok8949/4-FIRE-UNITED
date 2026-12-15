# Firebase Emulator Validation (4FU Notifications)

This guide is for local validation only. It does not deploy Functions, change Hosting,
write to the production Firestore database, or send real Telegram/FCM notifications.

## Isolated project requirement

Always use the demo project ID below. Do not use `fire-united` for emulator tests.

```powershell
firebase emulators:start --only auth,firestore,functions --project demo-4fu-notifications
```

The repository's `firebase.json` now defines local Auth, Functions, and Firestore
ports (9099, 5001, and 8080). Emulator UI is disabled. Firebase CLI may load both
configured Functions codebases when starting the Functions emulator; inspect the
startup output and stop if the intended notification codebase cannot be isolated
from legacy Functions. Do not switch to a real project as a workaround.

## Install and start

From the repository root:

```powershell
npm ci --prefix firebase-functions
npx firebase-tools emulators:start --only auth,firestore,functions --project demo-4fu-notifications
```

If the Firebase CLI prompts to download emulator binaries, allow it only for this
local demo-project session. Keep the emulator process running in its own terminal.

## Safe validation order

1. Confirm the CLI banner shows project `demo-4fu-notifications`, not
   `fire-united`.
2. Confirm Auth, Firestore, and Functions emulators bind to localhost ports
   9099, 8080, and 5001.
3. Confirm Functions startup completes without initialization or deployment-lint
   errors. Do not treat startup alone as proof that callable flows work.
4. Use Auth Emulator test accounts only. Do not sign in with a production account.
5. Exercise player notification inbox/read-state/preferences only against the
   Firestore Emulator and synthetic player/notification documents.
6. Verify an unapproved or non-allowlisted Telegram admin is denied by the
   callable before any upstream request.
7. Keep Telegram send flags disabled and do not add real bot/chat credentials.
   The Worker gateway should fail closed if its Preview URL/token are absent.
8. Stop emulators with Ctrl+C. Emulator data is local test data.

## Important limitations

- The existing unit tests and GitHub CI are not a Firebase Emulator end-to-end
  run. Record emulator results separately after running them locally.
- Do not test live Telegram dispatch, real FCM delivery, production Firestore,
  Hosting, or Cloudflare production services from this guide.
- If a callable needs Secret Manager values, use only synthetic local emulator
  secrets in an untracked local configuration. Never commit secret files or
  paste secret values into chat.
- No production deployment command belongs in this procedure.

## Current status

Emulator configuration is committed to the PR branch. A local emulator run has
not yet been executed by the repository owner, so runtime verification remains
pending.
