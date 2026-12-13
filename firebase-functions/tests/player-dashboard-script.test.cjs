const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("player dashboard inline scripts parse without syntax errors", () => {
  const htmlPath = path.join(__dirname, "../../player-dashboard.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)]
      .map((match) => match[1])
      .filter((source) => source.trim());
  assert.ok(scripts.length > 0, "expected inline scripts in player dashboard");
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new Function(source), "inline script " + index + " must parse");
  });
});
