// Run with: node --test tests/help_map.test.js   (also run by tests/test_js_logic.py)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const MAP = require("../web/help_map.js");

const web = path.join(__dirname, "..", "web");
const sources = fs.readdirSync(web).filter((f) => /\.(html|js)$/.test(f) && f !== "help_map.js").map((f) => fs.readFileSync(path.join(web, f), "utf8")).join("\n");

test("every tip has a title and a short plain sentence", () => {
  assert.ok(MAP.length > 30);
  for (const r of MAP) {
    assert.ok(r.sel && r.title && r.text, r.sel);
    assert.ok(r.text.length <= 140, `too long: ${r.sel}`);
    assert.ok(!/[—–]/.test(r.text + r.title), `no dashes: ${r.sel}`);
  }
  assert.equal(new Set(MAP.map((r) => r.sel)).size, MAP.length, "one tip per selector");
});

test("every id and class a tip points at exists in the app", () => {
  for (const r of MAP) {
    for (const m of r.sel.matchAll(/[#.]([A-Za-z][\w-]*)/g)) assert.ok(sources.includes(m[1]), `${m[1]} (${r.sel}) not found`);
  }
});
