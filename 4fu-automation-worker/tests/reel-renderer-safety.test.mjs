import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");
const start = source.indexOf("async function renderFreeLocalReel()");
const end = source.indexOf("\nfunction renderDrafts()", start);
assert.ok(start >= 0 && end > start, "local Reel renderer must exist");
const renderer = source.slice(start, end);

test("Reel renderer contains no escaped newline token that would break JavaScript parsing", () => {
  assert.doesNotMatch(renderer, /\\n\s*(?:const|let|if|try)/);
});

test("generated soundtrack failures are caught by the renderer error handler", () => {
  assert.match(renderer, /try\s*\{[\s\S]{0,220}createOriginalReelMusic\(\)/);
  assert.match(renderer, /catch\(error\)\{message\.textContent="Local render error:/);
});

test("renderer reports encoding completion only after FFmpeg exits successfully", () => {
  const execAt = renderer.indexOf("const code=await ff.exec(args)");
  const completeAt = renderer.indexOf("Encoding complete. Loading MP4 into preview");
  assert.ok(execAt >= 0 && completeAt > execAt);
  assert.match(renderer.slice(execAt, completeAt), /if\(code!==0\)throw/);
});

test("local render remains private and does not publish or upload gameplay", () => {
  assert.match(renderer, /Nothing was uploaded or published/);
  assert.match(renderer, /URL\.createObjectURL\(blob\)/);
});

test("multi-clip Reels use timed cinematic crossfades when clip metadata is available", () => {
  assert.match(source, /async function getReelClipDuration\(file\)/);
  assert.match(renderer, /Promise\.all\(files\.map\(getReelClipDuration\)\)/);
  assert.match(renderer, /xfade=transition=fade:duration=/);
  assert.match(renderer, /concat=n=\"\+inputs\.length/);
});

test("Reel export is encoded at the intended 1080x1920 vertical resolution", () => {
  assert.match(renderer, /scale=1188:2112/);
  assert.match(renderer, /crop=1080:1920/);
  assert.match(renderer, /-preset\",\"veryfast\",\"-crf\",\"20/);
  assert.match(renderer, /1080×1920/);
});
