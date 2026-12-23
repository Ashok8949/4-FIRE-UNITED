import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.resolve(here, "../src/index.js");
const originalSource = await readFile(workerPath, "utf8");
const executableSource = originalSource.replace("export default {", "globalThis.__worker = {").replace(/^import\\s.*;\\s*$/gm, "");
if (executableSource === originalSource) throw new Error("Could not locate Worker module export");

const FIXED_NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [FIXED_NOW]));
  }
  static now() { return FIXED_NOW; }
}
const context = vm.createContext({ Date: FixedDate, URL, console });
new vm.Script(executableSource + "\nglobalThis.__test = { verifyNewsItem, newsTitleSimilarity, findDuplicateNews };", {
  filename: "src/index.js"
}).runInContext(context);
const verifyNewsItem = context.__test.verifyNewsItem;

function makeAssessment(overrides = {}) {
  return {
    category: "tournament",
    credibility: "official_source",
    confidence: 95,
    risk: "low",
    summary: "Test assessment",
    key_facts: [],
    missing_information: [],
    event_status: "unknown",
    event_start_date: null,
    event_end_date: null,
    registration_status: "not_announced",
    registration_deadline: null,
    recommendation: "eligible_for_draft",
    ...overrides
  };
}

async function verify({ title, description = "", publishedAt = "2026-12-10T10:00:00Z", assessment }) {
  const item = {
    approval_id: 1,
    status: "pending",
    approval_content: "{}",
    title,
    description,
    content_url: "https://example.test/source",
    region: "India",
    published_at: publishedAt,
    source_name: "Free Fire India Official",
    feed_url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC4AB0_ectRryjCF_ugD0U8w"
  };
  const db = {
    prepare(sql) {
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
    AI: {
      async run() {
        return { choices: [{ message: { content: JSON.stringify(assessment) } }] };
      }
    }
  };
  const result = await verifyNewsItem(env, 1);
  assert.equal(result.approvalId, 1);
  return result.verification;
}

test("game update with esports-like wording is not assigned tournament dates", async () => {
  const v = await verify({
    title: "Free Fire India X BEN 10 | Full Animation",
    description: "Special animation released November 30, 2026",
    publishedAt: "2026-11-30T10:00:00Z",
    assessment: makeAssessment({
      category: "game_update",
      event_status: "ongoing",
      event_start_date: "2026-11-30",
      event_end_date: "2026-12-29"
    })
  });
  assert.equal(v.event_status, "unknown");
  assert.equal(v.event_start_date, null);
  assert.equal(v.event_end_date, null);
});

test("result category without explicit outcome evidence stays unknown", async () => {
  const v = await verify({
    title: "Campus Cup Season 2 | Grand Finals | Champion Rush",
    description: "The event takes place December 13th.",
    publishedAt: "2026-12-10T10:00:00Z",
    assessment: makeAssessment({
      category: "result",
      event_status: "ongoing",
      event_start_date: "2026-12-13",
      event_end_date: "2026-12-13"
    })
  });
  assert.equal(v.event_status, "unknown");
  assert.equal(v.event_start_date, "2026-12-13");
  assert.equal(v.recommendation, "human_review");
});

test("future source-backed event dates produce upcoming status", async () => {
  const v = await verify({
    title: "City Cup dates January 15, 2027",
    description: "Registration open. Register now.",
    assessment: makeAssessment({
      event_start_date: "2027-01-15",
      event_end_date: "2027-01-15",
      registration_status: "open"
    })
  });
  assert.equal(v.event_status, "upcoming");
  assert.equal(v.registration_status, "open");
});

test("past registration deadline closes an AI-reported open registration", async () => {
  const v = await verify({
    title: "City Cup January 15, 2027",
    description: "Registration closes December 12, 2026.",
    assessment: makeAssessment({
      event_start_date: "2027-01-15",
      event_end_date: "2027-01-15",
      registration_status: "open",
      registration_deadline: "2026-12-12"
    })
  });
  assert.equal(v.registration_status, "closed");
  assert.equal(v.event_status, "upcoming");
  assert.equal(v.recommendation, "eligible_for_draft");
});

test("explicit closing-soon registration evidence is preserved", async () => {
  const v = await verify({
    title: "City Cup January 15, 2027",
    description: "Registration closes soon. Last date to register is January 10, 2027.",
    assessment: makeAssessment({
      event_start_date: "2027-01-15",
      event_end_date: "2027-01-15",
      registration_status: "closing_soon",
      registration_deadline: "2027-01-10"
    })
  });
  assert.equal(v.registration_status, "closing_soon");
  assert.equal(v.event_status, "upcoming");
});

test("past event without result evidence is completed, not upcoming", async () => {
  const v = await verify({
    title: "City Cup dates December 10, 2026",
    description: "The event concluded after the final day.",
    assessment: makeAssessment({
      event_start_date: "2026-12-10",
      event_end_date: "2026-12-10"
    })
  });
  assert.equal(v.event_status, "completed");
});

test("past tournament with incidental results wording is completed", async () => {
  const v = await verify({
    title: "FFWS Global Finals 2026 — Grand Finals",
    description: "The event took place November 28, 2026. More results coverage will follow in a later recap.",
    publishedAt: "2026-11-28T16:54:28Z",
    assessment: makeAssessment({
      category: "tournament",
      event_start_date: "2026-11-28",
      event_end_date: "2026-11-28",
      event_status: "results_published"
    })
  });
  assert.equal(v.event_status, "completed");
  assert.equal(v.recommendation, "human_review");
});

test("past tournament with an explicitly published winner is results_published", async () => {
  const v = await verify({
    title: "City Cup Grand Finals December 10, 2026",
    description: "Official final standings have been published. Team Alpha won the grand final.",
    assessment: makeAssessment({
      category: "tournament",
      event_start_date: "2026-12-10",
      event_end_date: "2026-12-10"
    })
  });
  assert.equal(v.event_status, "results_published");
});

test("past event with explicit result evidence is results_published", async () => {
  const v = await verify({
    title: "City Cup results December 10, 2026",
    description: "Official results and final standings are published.",
    assessment: makeAssessment({
      event_start_date: "2026-12-10",
      event_end_date: "2026-12-10"
    })
  });
  assert.equal(v.event_status, "results_published");
});

test("missing event date remains unknown and requires human review", async () => {
  const v = await verify({
    title: "FFWS India 2027 Spring — Coming soon",
    description: "More details will be announced soon.",
    assessment: makeAssessment({ event_status: "announced" })
  });
  assert.equal(v.event_status, "announced");
  assert.equal(v.event_start_date, null);
  assert.equal(v.event_end_date, null);
  assert.equal(v.recommendation, "human_review");
});

test("yearless ordinal date is resolved only against nearby publication year", async () => {
  const v = await verify({
    title: "India Invitational",
    description: "Grand final on December 13th.",
    publishedAt: "2026-12-10T10:00:00Z",
    assessment: makeAssessment({
      event_start_date: "2026-12-13",
      event_end_date: "2026-12-13"
    })
  });
  assert.equal(v.event_start_date, "2026-12-13");
  assert.equal(v.event_status, "ongoing");
});


test("explicitly closed registration stays closed for a future event", async () => {
  const v = await verify({
    title: "City Cup dates January 15, 2027",
    description: "Registration is closed. The event starts January 15, 2027.",
    assessment: makeAssessment({
      event_start_date: "2027-01-15",
      event_end_date: "2027-01-15",
      registration_status: "closed"
    })
  });
  assert.equal(v.event_status, "upcoming");
  assert.equal(v.registration_status, "closed");
  assert.equal(v.recommendation, "eligible_for_draft");
});

test("multiple source dates are not guessed as a single event date", async () => {
  const v = await verify({
    title: "City Cup announcement",
    description: "Registration opens December 20, 2026. Finals are January 15, 2027.",
    assessment: makeAssessment({
      event_start_date: null,
      event_end_date: null,
      registration_status: "unknown"
    })
  });
  assert.equal(v.event_start_date, null);
  assert.equal(v.event_end_date, null);
  assert.equal(v.event_status, "unknown");
  assert.equal(v.recommendation, "human_review");
});

test("duplicate tournament headlines are matched for enrichment", async () => {
  const result = await context.__test.findDuplicateNews(
    {},
    "Free Fire India Championship 2027 Grand Finals",
    [{ id: 42, title: "Free Fire India Championship 2027 - Grand Finals" }]
  );
  assert.equal(result.id, 42);
  assert.ok(result.score >= 0.78);
});

test("different seasonal tournament editions are not merged", () => {
  const score = context.__test.newsTitleSimilarity(
    "Asia Invitational Summer",
    "Asia Invitational Fall"
  );
  assert.equal(score, 0);
});

test("different numbered tournament editions are not merged", () => {
  const score = context.__test.newsTitleSimilarity(
    "Campus Cup Season 2",
    "Campus Cup Season 3"
  );
  assert.equal(score, 0);
});

test("explicit multi-day tournament range preserves both dates and closed registration", async () => {
  const v = await verify({
    title: "National Cup 2026 — tournament schedule",
    description: "The tournament runs from December 10, 2026 to December 11, 2026. Registration is closed.",
    publishedAt: "2026-12-09T10:00:00Z",
    assessment: makeAssessment({
      event_start_date: "2026-12-10",
      event_end_date: "2026-12-11",
      registration_status: "closed"
    })
  });
  assert.equal(v.event_start_date, "2026-12-10");
  assert.equal(v.event_end_date, "2026-12-11");
  assert.equal(v.event_status, "completed");
  assert.equal(v.registration_status, "closed");
  assert.equal(v.recommendation, "eligible_for_draft");
});

test("same tournament edition with punctuation differences is still a duplicate", async () => {
  const result = await context.__test.findDuplicateNews(
    {},
    "Free Fire India Championship 2027: Grand Finals!",
    [{ id: 77, title: "Free Fire India Championship 2027 - Grand Finals" }]
  );
  assert.equal(result.id, 77);
  assert.ok(result.score >= 0.78);
});

test("closed registration wording is not mistaken for open registration", async () => {
  const v = await verify({
    title: "City Cup January 15, 2027",
    description: "Registration is closed. The event starts January 15, 2027.",
    assessment: makeAssessment({
      event_start_date: "2027-01-15",
      event_end_date: "2027-01-15",
      registration_status: "open"
    })
  });
  assert.equal(v.registration_status, "closed");
});
