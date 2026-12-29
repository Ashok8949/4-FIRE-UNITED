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
const validationWorkflow = await readRepo(".github/workflows/approval-queue-tests.yml");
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

test("live Telegram and Instagram delivery stay explicitly disabled in preview", () => {
  for (const vars of [wrangler.vars, wrangler.env.previews.vars, wrangler.env.production.vars]) {
    assert.equal(vars.TELEGRAM_ENABLED, "false");
    assert.equal(vars.TELEGRAM_LIVE_SEND, "false");
    assert.equal(vars.INSTAGRAM_AUTO_PUBLISH_ENABLED, "false");
    assert.equal(vars.INSTAGRAM_LIVE_PUBLISH, "false");
  }
  assert.ok(wrangler.vars.TELEGRAM_CHAT_IDS, "Telegram destination must be configured before activation");
  assert.match(wrangler.vars.META_REDIRECT_URI, /\/auth\/meta\/callback$/);
});

test("preview deploy installs locked deps, tests first, and targets previews explicitly", () => {
  assert.match(deployWorkflow, /npm ci --ignore-scripts --no-audit --no-fund/);
  assert.match(deployWorkflow, /node --test tests\/\*\.test\.mjs/);
  assert.match(deployWorkflow, /wrangler@4 deploy --config wrangler\.jsonc --env previews/);
  assert.doesNotMatch(deployWorkflow, /npm install --no-save wrangler/);
  for (const triggerPath of ["js/live-newsroom.js", "js/tournaments.js"]) {
    assert.ok(deployWorkflow.includes(`'${triggerPath}'`), `${triggerPath} must trigger hosting deploy`);
    assert.ok(validationWorkflow.includes(`"${triggerPath}"`), `${triggerPath} must trigger validation`);
  }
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
