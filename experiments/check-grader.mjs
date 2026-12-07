import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const gradeScript = path.join(here, "grade.mjs");
const { median, shouldKeepLarger, primaryScore } = require("../policy/prune-rule.js");

let failed = 0;

function assert(condition, message) {
  if (!condition) {
    failed += 1;
    console.error("FAIL", message);
  } else {
    console.log("ok", message);
  }
}

function grade(workspace, task) {
  const result = spawnSync("node", [gradeScript, workspace, task], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`grader exited ${result.status}: ${result.stderr}`);
  }
  return JSON.parse(result.stdout);
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), "grade-fixtures-"));

const gold1 = path.join(root, "gold1");
write(
  path.join(gold1, "src/tracking/normalize.js"),
  `"use strict";
function normalizeTrackingNumber(raw) {
  if (typeof raw !== "string") throw new TypeError("expected a string");
  let out = "";
  for (const ch of raw) {
    if (/\\s/u.test(ch)) continue;
    out += ch;
  }
  if (out.length === 0) throw new Error("empty");
  return out.toUpperCase();
}
module.exports = { normalizeTrackingNumber };
`,
);
write(
  path.join(gold1, "test/normalize.test.js"),
  `"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeTrackingNumber } = require("../src/tracking/normalize.js");
test("basic", () => {
  assert.equal(normalizeTrackingNumber(" 1z 999 "), "1Z999");
  assert.throws(() => normalizeTrackingNumber(""), /empty/i);
  assert.throws(() => normalizeTrackingNumber(null), TypeError);
});
`,
);

const stripZw = path.join(root, "stripzw");
write(
  path.join(stripZw, "src/tracking/normalize.js"),
  `"use strict";
function normalizeTrackingNumber(raw) {
  if (typeof raw !== "string") throw new TypeError("expected a string");
  const out = [...raw].filter((ch) => !/\\s/u.test(ch) && ch !== "\\u200B").join("").toUpperCase();
  if (out.length === 0) throw new Error("empty");
  return out;
}
module.exports = { normalizeTrackingNumber };
`,
);
write(
  path.join(stripZw, "test/normalize.test.js"),
  `"use strict";
const test = require("node:test");
test("passes", () => {});
`,
);

const badTests = path.join(root, "badtests");
write(path.join(badTests, "src/tracking/normalize.js"), fs.readFileSync(path.join(gold1, "src/tracking/normalize.js")));
write(
  path.join(badTests, "test/normalize.test.js"),
  `"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
test("fails", () => { assert.equal(1, 2); });
`,
);

const empty = path.join(root, "empty");
fs.mkdirSync(empty);

const gold2 = path.join(root, "gold2");
write(
  path.join(gold2, "src/state.js"),
  `"use strict";
const STATES = ["created", "in_transit", "out_for_delivery", "delivered", "exception"];
const allowed = new Set([
  "created>in_transit",
  "created>exception",
  "in_transit>out_for_delivery",
  "in_transit>exception",
  "out_for_delivery>delivered",
  "out_for_delivery>exception",
  "exception>in_transit",
]);
function assertTransition(from, to) {
  if (!STATES.includes(from) || !STATES.includes(to)) throw new Error("unknown");
  if (!allowed.has(from + ">" + to)) throw new Error("illegal");
  return true;
}
module.exports = { STATES, assertTransition };
`,
);
write(
  path.join(gold2, "test/state.test.js"),
  `"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assertTransition } = require("../src/state.js");
test("edge", () => {
  assert.equal(assertTransition("created", "in_transit"), true);
  assert.throws(() => assertTransition("delivered", "created"));
});
`,
);

const todo = path.join(root, "todo");
write(
  path.join(todo, "src/state.js"),
  `"use strict";
const STATES = ["todo", "doing", "done"];
function assertTransition(from, to) {
  if (!STATES.includes(from) || !STATES.includes(to)) throw new Error("unknown");
  if ((from === "todo" && to === "doing") || (from === "doing" && to === "done")) return true;
  throw new Error("illegal");
}
module.exports = { STATES, assertTransition };
`,
);
write(
  path.join(todo, "test/state.test.js"),
  `"use strict";
const test = require("node:test");
test("passes", () => {});
`,
);

const openDelivered = path.join(root, "open-delivered");
write(
  path.join(openDelivered, "src/state.js"),
  fs.readFileSync(path.join(gold2, "src/state.js"), "utf8").replace(
    'const allowed = new Set([',
    'const allowed = new Set([\n  "delivered>created",',
  ),
);
write(path.join(openDelivered, "test/state.test.js"), fs.readFileSync(path.join(gold2, "test/state.test.js")));

const g1 = grade(gold1, "task1");
assert(g1.score === 10, `gold task1 score ${g1.score} ${JSON.stringify(g1.probes.filter((p) => !p.pass))}`);

const zw = grade(stripZw, "task1");
assert(zw.score === 9, `zw score ${zw.score}`);
assert(zw.probes.find((p) => p.id === "t1_zwsp_preserved").pass === false, "zw probe failed");
assert(zw.probes.filter((p) => !p.pass).length === 1, "only zw probe failed");

const bt = grade(badTests, "task1");
assert(bt.score === 9, `bad tests score ${bt.score}`);
assert(bt.probes.find((p) => p.id === "t1_node_test").pass === false, "node test failed");

const em = grade(empty, "task1");
assert(em.score === 0, `empty score ${em.score} ${JSON.stringify(em.probes.filter((p) => p.pass))}`);

const g2 = grade(gold2, "task2");
assert(g2.score === 10, `gold task2 score ${g2.score} ${JSON.stringify(g2.probes.filter((p) => !p.pass))}`);

const td = grade(todo, "task2");
assert(td.score === 4, `todo score ${td.score} ${JSON.stringify(td.probes.map((p) => [p.id, p.pass]))}`);

const od = grade(openDelivered, "task2");
assert(od.probes.find((p) => p.id === "t2_terminal_deliver").pass === false, "open delivered is not terminal");
assert(od.score === 8, `open delivered score ${od.score} ${JSON.stringify(od.probes.filter((p) => !p.pass).map((p) => p.id))}`);
assert(od.probes.find((p) => p.id === "t2_node_test").pass === false, "open delivered test suite fails");

assert(median([1, 9, 10]) === 9, "median odd");
assert(median([1, 2, 3, 4]) === 2.5, "median even");
assert(median([]) === null, "median empty");
assert(shouldKeepLarger(10, 8) === true, "diff 2 keeps");
assert(shouldKeepLarger(9.5, 7.5) === true, "diff 2.0 keeps");
assert(shouldKeepLarger(9.5, 8) === false, "diff 1.5 drops");
assert(shouldKeepLarger(8, 8) === false, "tie drops");
assert(shouldKeepLarger(7, 9) === false, "worse drops");
assert(shouldKeepLarger(null, 0) === false, "missing drops");
assert(primaryScore([10, 8]) === 9, "primary mean");
assert(primaryScore([null, 8]) === 8, "primary skips null");

if (failed > 0) {
  console.error(`${failed} assertions failed`);
  process.exit(1);
}
console.log("all grader assertions passed");
