import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const readRepo = (relativePath) => readFile(path.join(repoRoot, relativePath), "utf8");

const wrangler = JSON.parse(await readRepo("4fu-automation-worker/wrangler.jsonc"));
const deployWorkflow = await readRepo(".github/workflows/deploy-4fu-preview.yml");
const liveNewsroom = await readRepo("js/live-newsroom.js");
const rootPackage = JSON.parse(await readRepo("package.json"));

test("top-level and previews Worker variables cannot drift apart", () => {
  assert.deepEqual(wrangler.vars, wrangler.env.previews.vars);
  assert.equal(wrangler.name, wrangler.env.previews.name);
  assert.equal(
    wrangler.d1_databases[0].database_id,
    wrangler.env.previews.d1_databases[0].database_id,
  );
});

test("approved Instagram posts publish live automatically; Telegram and safety-preview stay off", () => {
  for (const vars of [wrangler.vars, wrangler.env.previews.vars, wrangler.previews.vars]) {
    assert.equal(vars.INSTAGRAM_AUTO_PUBLISH_ENABLED, "true");
    assert.equal(vars.INSTAGRAM_LIVE_PUBLISH, "true");
    assert.equal(vars.TELEGRAM_ENABLED, "false");
    assert.equal(vars.TELEGRAM_LIVE_SEND, "false");
  }
  assert.equal(wrangler.env.production.vars.INSTAGRAM_AUTO_PUBLISH_ENABLED, "false");
  assert.equal(wrangler.env.production.vars.INSTAGRAM_LIVE_PUBLISH, "false");
  assert.equal(wrangler.env.production.vars.TELEGRAM_ENABLED, "false");
  assert.equal(wrangler.env.production.vars.TELEGRAM_LIVE_SEND, "false");
  assert.ok(wrangler.vars.TELEGRAM_CHAT_IDS, "Telegram destination must be configured before activation");
  assert.match(wrangler.vars.META_REDIRECT_URI, /\/auth\/meta\/callback$/);
});

test("preview deploy workflow deploys the preview Worker and Firebase Hosting", () => {
  // The top-level and previews Wrangler targets are kept identical by the
  // parity test above, so either deploy target resolves to the same preview
  // Worker, D1 database, queues and variables.
  assert.match(deployWorkflow, /4fu-automation-worker\/\*\*/);
  assert.match(deployWorkflow, /admin\/\*\*/);
  assert.match(deployWorkflow, /wrangler(?:@4)? deploy --config wrangler\.jsonc/);
  assert.match(deployWorkflow, /action-hosting-deploy/);
});

test("public live newsroom reads from the canonical preview automation Worker", () => {
  assert.match(
    liveNewsroom,
    /https:\/\/4fu-preview-automation-worker\.4fu-freefire\.workers\.dev\/api\/public\/news\?limit=30/,
  );
  assert.doesNotMatch(liveNewsroom, /feature-[a-z0-9-]*4fu-automation-worker/);
});

test("root npm test runs the automation regression suite", () => {
  assert.match(rootPackage.scripts.test, /4fu-automation-worker\/tests\/\*\.test\.mjs/);
  assert.doesNotMatch(rootPackage.scripts.test, /no test specified/);
  assert.equal(rootPackage.main, undefined);
});
