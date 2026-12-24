import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const migration = await readFile(path.resolve(here, "../migrations/0003_durable_automation_queue.sql"), "utf8");
const worker = await readFile(path.resolve(here, "../src/index.js"), "utf8");
const wrangler = await readFile(path.resolve(here, "../wrangler.jsonc"), "utf8");

test("durable queue migration creates retryable jobs and expiring worker locks", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS automation_jobs/);
  assert.match(migration, /status IN \('queued','processing','retry','completed','dead'\)/);
  assert.match(migration, /lease_token TEXT/);
  assert.match(migration, /lease_expires_at TEXT/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS automation_locks/);
  assert.match(migration, /idx_automation_jobs_dispatch/);
});

test("Preview binds the durable producer to the queue consumed by this Worker", () => {
  const preview = wrangler.slice(wrangler.indexOf('"previews"'), wrangler.indexOf('"production"'));
  assert.match(preview, /"binding": "AUTOMATION_QUEUE"/);
  assert.match(preview, /"binding": "MANUAL_AUTOMATION_QUEUE"/);
  assert.match(preview, /"queue": "4fu-preview-manual-automation"/);
  assert.match(preview, /"max_concurrency": 1/);
});

test("pipeline persists and dispatches news verification jobs only when the queue binding exists", () => {
  assert.match(worker, /async function enqueueNewsVerificationJobs/);
  assert.match(worker, /INSERT OR IGNORE INTO automation_jobs/);
  assert.match(worker, /env\.AUTOMATION_QUEUE\.send\(\{\s*jobKey: job\.job_key,\s*jobType: job\.job_type\s*\}\)/);
});

test("consumer atomically leases jobs, chains AI drafts, and uses bounded durable retries", () => {
  assert.match(worker, /async function runAutomationQueueJob/);
  assert.match(worker, /lease_token=\?, lease_expires_at=\?/);
  assert.match(worker, /jobType === "news_verify_batch"/);
  assert.match(worker, /jobKey \+ "-drafts"/);
  assert.match(worker, /else \{[\s\S]{0,100}generateEligibleNewsDraftBatch\(env, payload\.limit \|\| 1\)/);
  assert.match(worker, /attempts >= maxAttempts/);
  assert.match(worker, /dead \? "dead" : "retry"/);
  assert.match(worker, /message\.ack\(\);[\s\S]{0,250}continue;/);
});

test("Cloudflare PR production environment is redirected to an isolated Preview Worker and D1", () => {
  const config = JSON.parse(wrangler);
  const production = config.env.production;
  assert.equal(production.name, "4fu-pr17-safety-preview-worker");
  assert.equal(production.d1_databases[0].database_name, "4fu-automation-pr6-preview-db");
  assert.equal(production.d1_databases[0].database_id, "c1bd5b9c-0501-402e-bc59-78fdd0394832");
  assert.equal(production.vars.INSTAGRAM_AUTO_PUBLISH_ENABLED, "false");
  assert.equal(production.vars.INSTAGRAM_LIVE_PUBLISH, "false");
  assert.equal(production.vars.TELEGRAM_LIVE_SEND, "false");
});

test("cron redispatch recovers expired processing leases and stale Queue deliveries", () => {
  assert.match(worker, /WHERE status = 'processing'[\s\S]{0,180}lease_expires_at <= \?/);
  assert.match(worker, /SET queue_sent_at = NULL[\s\S]{0,180}queue_sent_at <= \?/);
  assert.match(worker, /attempts >= max_attempts THEN 'dead' ELSE 'retry'/);
});

test("default Wrangler target is also Preview-only and queue-enabled", () => {
  const config = JSON.parse(wrangler);
  assert.equal(config.name, "4fu-preview-automation-worker");
  assert.equal(config.d1_databases[0].database_name, "4fu-automation-pr6-preview-db");
  assert.ok(config.queues.producers.some(binding => binding.binding === "AUTOMATION_QUEUE"));
  assert.ok(config.queues.consumers.some(consumer => consumer.queue === "4fu-preview-manual-automation"));
});
