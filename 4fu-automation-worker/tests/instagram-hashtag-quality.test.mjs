import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");
const start = source.indexOf("function curateInstagramHashtags");
const end = source.indexOf("async function generateAiDraft", start);
assert.ok(start >= 0 && end > start, "Instagram hashtag curator must exist");
const context = vm.createContext({});
new vm.Script(source.slice(start, end) + "\nglobalThis.curate = curateInstagramHashtags;").runInContext(context);

test("BPL Free Fire news gets five targeted event, game and 4FU tags", () => {
  const tags = context.curate([], "BPL S2 Booyah Premier League Free Fire India matches start January 15");
  assert.equal(tags.split(" ").length, 5);
  assert.ok(tags.includes("#BooyahPremierLeague"));
  assert.ok(tags.includes("#BPLSeason2"));
  assert.ok(tags.includes("#FreeFireIndia"));
  assert.ok(tags.includes("#FreeFireEsports"));
  assert.ok(tags.includes("#4FUUnited"));
});

test("generic viral bait is removed and the brand tag is retained", () => {
  const tags = context.curate(["viral", "#reels", "#explore", "#fyp", "#FreeFireUpdate"], "Free Fire India update");
  assert.equal(tags.split(" ").length, 5);
  assert.ok(tags.includes("#4FUUnited"));
  assert.ok(!tags.includes("#viral"));
  assert.ok(!tags.includes("#reels"));
  assert.ok(!tags.includes("#explore"));
  assert.ok(!tags.includes("#fyp"));
});
