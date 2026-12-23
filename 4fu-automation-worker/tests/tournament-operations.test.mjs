import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");
const executable = source.replace("export default {", "globalThis.__worker = {").replace(/^import\\s.*;\\s*$/gm, "");
if (executable === source) throw new Error("Could not locate Worker module export");
const FIXED_NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [FIXED_NOW])); }
  static now() { return FIXED_NOW; }
}
const context = vm.createContext({ Date: FixedDate, URL, console });
new vm.Script(
  executable + "\nglobalThis.__test = { validTournamentDate, buildTournamentAlertSchedule, syncTournamentLifecycle };",
  { filename: "src/index.js" }
).runInContext(context);
const { validTournamentDate, buildTournamentAlertSchedule, syncTournamentLifecycle } = context.__test;

test("tournament date validation rejects impossible dates and accepts leap days", () => {
  assert.equal(validTournamentDate("2028-02-29"), true);
  assert.equal(validTournamentDate("2027-02-29"), false);
  assert.equal(validTournamentDate("2027-06-31"), false);
  assert.equal(validTournamentDate("2027-12-13"), true);
  assert.equal(validTournamentDate("13-12-2027"), false);
});

test("event reminders are scheduled once for the day before and event date", () => {
  const alerts = buildTournamentAlertSchedule({
    title: "4FU Winter Cup",
    event_start_date: "2026-12-20",
    registration_status: "closed"
  });
  assert.deepEqual(Array.from(alerts, x => x.type), ["event_24h", "event_day"]);
  assert.equal(alerts[0].dueAt, "2026-12-19T00:00:00.000Z");
  assert.equal(alerts[1].dueAt, "2026-12-20T00:00:00.000Z");
});

test("open registration gets 72h, 24h and 6h deadline reminders", () => {
  const alerts = buildTournamentAlertSchedule({
    title: "4FU Winter Cup",
    event_start_date: "2026-12-20",
    registration_status: "open",
    registration_deadline: "2026-12-16"
  });
  assert.deepEqual(
    Array.from(alerts.filter(x => x.type.startsWith("registration_")), x => x.type),
    ["registration_72h", "registration_24h", "registration_6h"]
  );
});

test("closed registration and invalid deadlines never create deadline reminders", () => {
  const closed = buildTournamentAlertSchedule({
    title: "Closed Cup", event_start_date: "2026-12-20",
    registration_status: "closed", registration_deadline: "2026-12-16"
  });
  const invalid = buildTournamentAlertSchedule({
    title: "Bad Date Cup", event_start_date: "2026-12-20",
    registration_status: "open", registration_deadline: "2026-02-30"
  });
  assert.equal(closed.some(x => x.type.startsWith("registration_")), false);
  assert.equal(invalid.some(x => x.type.startsWith("registration_")), false);
});

test("a tournament first seen inside the 6-hour deadline window gets one immediate catch-up reminder", () => {
  const alerts = buildTournamentAlertSchedule({
    title: "Late Entry Cup",
    event_start_date: "2026-12-20",
    registration_status: "open",
    registration_deadline: "2026-12-13"
  }, Date.UTC(2026, 11, 13, 20, 0, 0));
  const deadlineAlerts = alerts.filter(x => x.type.startsWith("registration_"));
  assert.equal(deadlineAlerts.length, 1);
  assert.equal(deadlineAlerts[0].type, "registration_6h");
  assert.equal(deadlineAlerts[0].dueAt, new Date(Date.UTC(2026, 11, 13, 20, 0, 0)).toISOString());
});

function makeDb(rows) {
  const writes = { events: [], alerts: [], ddl: [], logs: [], cancellations: [] };
  return {
    writes,
    prepare(sql) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async all() {
          if (sql.includes("FROM approvals a")) return { results: rows };
          return { results: [] };
        },
        async first() {
          if (sql.includes("SELECT id FROM tournament_events")) {
            return { id: Number(args[0]) };
          }
          return null;
        },
        async run() {
          if (sql.startsWith("CREATE TABLE") || sql.startsWith("CREATE INDEX")) writes.ddl.push(sql);
          if (sql.includes("INSERT INTO tournament_events")) writes.events.push(args);
          if (sql.includes("INSERT INTO tournament_alerts")) writes.alerts.push(args);
          if (sql.includes("INSERT INTO activity_logs")) writes.logs.push(args);
          if (sql.startsWith("UPDATE tournament_alerts")) writes.cancellations.push({ sql, args });
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
}

test("sync tracks approved and pending tournaments but only queues alerts after human approval", async () => {
  const rows = [
    {
      approval_id: 1, item_id: 101, approval_status: "pending", item_type: "tournament",
      title: "Pending Cup", region: "India", content_url: "https://example.test/pending",
      content: JSON.stringify({ ai_verification: {
        category: "tournament", event_status: "upcoming", event_start_date: "2026-12-20",
        event_end_date: "2026-12-21", registration_status: "open",
        registration_deadline: "2026-12-16", recommendation: "eligible_for_draft",
        source_reliability: { tier: "official" }
      } })
    },
    {
      approval_id: 2, item_id: 202, approval_status: "approved", item_type: "tournament",
      title: "Approved Cup", region: "India", content_url: "https://example.test/approved",
      content: JSON.stringify({ ai_verification: {
        category: "tournament", event_status: "upcoming", event_start_date: "2026-12-20",
        event_end_date: "2026-12-21", registration_status: "open",
        registration_deadline: "2026-12-16", recommendation: "eligible_for_draft",
        source_reliability: { tier: "official" }
      } })
    }
  ];
  const DB = makeDb(rows);
  const result = await syncTournamentLifecycle({ DB });
  assert.equal(result.tracked, 2);
  assert.equal(DB.writes.events.length, 2);
  assert.equal(DB.writes.alerts.length, 5);
  assert.ok(DB.writes.alerts.every(args => args[0] === 202));
});

test("missing dates and uncertain registration remain tracked for human review without reminders", async () => {
  const rows = [{
    approval_id: 3, item_id: 303, approval_status: "approved", item_type: "tournament",
    title: "Unclear Cup", region: "Global", content_url: "https://example.test/unclear",
    content: JSON.stringify({ ai_verification: {
      category: "tournament", event_status: "unknown", event_start_date: null,
      event_end_date: null, registration_status: "unknown", recommendation: "human_review"
    } })
  }];
  const DB = makeDb(rows);
  const result = await syncTournamentLifecycle({ DB });
  assert.equal(result.tracked, 1);
  assert.equal(result.reviewRequired, 1);
  assert.equal(DB.writes.alerts.length, 0);
});

test("invalid event ranges and registration deadlines are downgraded to review", async () => {
  const rows = [{
    approval_id: 4, item_id: 404, approval_status: "approved", item_type: "tournament",
    title: "Invalid Date Cup", region: "India", content_url: "https://example.test/invalid",
    content: JSON.stringify({ ai_verification: {
      category: "tournament", event_status: "upcoming", event_start_date: "2026-12-20",
      event_end_date: "2026-12-18", registration_status: "open",
      registration_deadline: "2026-12-22", recommendation: "eligible_for_draft"
    } })
  }];
  const DB = makeDb(rows);
  const result = await syncTournamentLifecycle({ DB });
  assert.equal(result.reviewRequired, 1);
  assert.equal(DB.writes.events[0][6], "2026-12-20");
  assert.equal(DB.writes.events[0][7], null);
  assert.equal(DB.writes.events[0][8], "unknown");
  assert.equal(DB.writes.events[0][9], null);
  assert.ok(DB.writes.cancellations.some(x => x.sql.includes("registration_72h")));
});

test("past events and closed registrations cancel stale pending reminder types", async () => {
  const rows = [{
    approval_id: 5, item_id: 505, approval_status: "approved", item_type: "tournament",
    title: "Finished Cup", region: "Global", content_url: "https://example.test/finished",
    content: JSON.stringify({ ai_verification: {
      category: "tournament", event_status: "completed", event_start_date: "2026-12-10",
      event_end_date: "2026-12-11", registration_status: "open",
      registration_deadline: "2026-12-09", recommendation: "human_review"
    } })
  }];
  const DB = makeDb(rows);
  const result = await syncTournamentLifecycle({ DB });
  assert.equal(result.tracked, 1);
  assert.equal(DB.writes.alerts.length, 0);
  assert.ok(DB.writes.cancellations.some(x => x.sql.includes("event_24h")));
  assert.ok(DB.writes.cancellations.some(x => x.sql.includes("registration_72h")));
});
