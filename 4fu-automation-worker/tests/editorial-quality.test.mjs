import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.resolve(here, "../src/index.js");
const source = await readFile(workerPath, "utf8");
const executable = source.replace("export default {", "globalThis.__worker = {").replace(/^import\\s.*;\\s*$/gm, "");
if (executable === source) throw new Error("Could not locate Worker module export");

const FIXED_NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [FIXED_NOW])); }
  static now() { return FIXED_NOW; }
}
const context = vm.createContext({ Date: FixedDate, URL, console });
new vm.Script(
  executable + "\nglobalThis.__test = { classifySourceReliability, regionMatches, parseStrictEventDate, hasFutureEventDate, verifyNewsItem };",
  { filename: "src/index.js" }
).runInContext(context);
const {
  classifySourceReliability, regionMatches, parseStrictEventDate,
  hasFutureEventDate, verifyNewsItem
} = context.__test;

test("configured official YouTube channel is trusted by channel ID, not its display name", () => {
  const result = classifySourceReliability("Untrusted display label", "https://www.youtube.com/feeds/videos.xml?channel_id=UC4AB0_ectRryjCF_ugD0U8w");
  assert.equal(result.tier, "official");
  assert.equal(result.credibility, "official_source");
});

test("Garena official domains and their subdomains are recognized", () => {
  assert.equal(classifySourceReliability("Anything", "https://ff.garena.com/news/rss").tier, "official");
  assert.equal(classifySourceReliability("Anything", "https://garena.com/feed").tier, "official");
});

test("established media is classified as media, never as official", () => {
  assert.equal(classifySourceReliability("IGN India", "https://in.ign.com/garena-free-fire.xml").credibility, "established_media");
  assert.equal(classifySourceReliability("TalkEsport", "https://www.talkesport.com/feed/").tier, "established_media");
});

test("Google News is marked as an aggregator requiring original-source review", () => {
  const result = classifySourceReliability("Google News — Free Fire", "https://news.google.com/rss/search?q=free+fire");
  assert.equal(result.tier, "aggregator");
  assert.equal(result.credibility, "unclear");
});

test("unknown and lookalike domains remain unverified even with official-sounding names", () => {
  assert.equal(classifySourceReliability("Free Fire Official", "https://freefire-official.example/feed").tier, "unverified");
  assert.equal(classifySourceReliability("TalkEsport", "https://talkesport.com.attacker.example/feed").tier, "unverified");
});

test("India region includes India-specific and global coverage", () => {
  assert.equal(regionMatches("India", "India"), true);
  assert.equal(regionMatches("India and Global", "IN"), true);
  assert.equal(regionMatches("Global", "India"), true);
});

test("Global region excludes India-only sources but includes combined sources", () => {
  assert.equal(regionMatches("India", "Global"), false);
  assert.equal(regionMatches("Global", "Global"), true);
  assert.equal(regionMatches("India and Global", "Global"), true);
});

test("blank region filter includes all; unknown region requires an exact match", () => {
  assert.equal(regionMatches("India", ""), true);
  assert.equal(regionMatches("Middle East", "Middle East"), true);
  assert.equal(regionMatches("India", "Middle East"), false);
});

test("strict date parser accepts valid leap days and rejects impossible calendar dates", () => {
  assert.equal(parseStrictEventDate("February 29, 2028")?.toISOString().slice(0, 10), "2028-02-29");
  assert.equal(parseStrictEventDate("February 29, 2027"), null);
  assert.equal(parseStrictEventDate("June 31, 2027"), null);
  assert.equal(parseStrictEventDate("2027-02-30"), null);
});

test("strict date parser accepts day-first dates and yearless dates", () => {
  assert.equal(parseStrictEventDate("20 Dec 2026")?.toISOString().slice(0, 10), "2026-12-20");
  assert.equal(parseStrictEventDate("December 20")?.toISOString().slice(0, 10), "2026-12-20");
});

test("future event detection rejects impossible dates that JavaScript Date would normalize", () => {
  assert.equal(hasFutureEventDate({ title: "Free Fire tournament", description: "Starts June 31, 2027." }), false);
  assert.equal(hasFutureEventDate({ title: "Free Fire tournament", description: "Starts December 20, 2026." }), true);
});

async function verifyWithSource(feedUrl, modelCredibility = "official_source") {
  const item = {
    approval_id: 9,
    status: "pending",
    approval_content: "{}",
    title: "Free Fire game update announced",
    description: "A new game update has been announced.",
    content_url: "https://example.test/story",
    region: "India",
    published_at: "2026-12-12T10:00:00Z",
    source_name: "Free Fire Official",
    feed_url: feedUrl
  };
  const assessment = {
    category: "game_update",
    credibility: modelCredibility,
    confidence: 99,
    risk: "low",
    summary: "A game update was announced.",
    key_facts: ["A game update was announced."],
    missing_information: [],
    event_status: "unknown",
    event_start_date: null,
    event_end_date: null,
    registration_status: "not_announced",
    registration_deadline: null,
    recommendation: "eligible_for_draft"
  };
  const db = {
    prepare() {
      return {
        bind() {
          return {
            async first() { return item; },
            async run() { return { success: true }; }
          };
        }
      };
    }
  };
  const env = {
    DB: db,
    AI: { async run() { return { choices: [{ message: { content: JSON.stringify(assessment) } }] }; } }
  };
  return verifyNewsItem(env, 9);
}

test("aggregator provenance overrides optimistic AI output and forces human review", async () => {
  const result = await verifyWithSource("https://news.google.com/rss/search?q=free+fire");
  assert.equal(result.verification.source_reliability.tier, "aggregator");
  assert.equal(result.verification.credibility, "unclear");
  assert.equal(result.verification.recommendation, "human_review");
});

test("established publisher cannot be promoted to official by model output", async () => {
  const result = await verifyWithSource("https://in.ign.com/garena-free-fire.xml", "official_source");
  assert.equal(result.verification.source_reliability.tier, "established_media");
  assert.equal(result.verification.credibility, "established_media");
});
