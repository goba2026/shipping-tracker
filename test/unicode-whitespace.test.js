"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// The frozen ablation probe treated U+FEFF as Unicode White_Space. It is not.
// JavaScript \\s and trim() still remove it for web compatibility. All nine
// task-1 replicates kept the character, so this test records the distinction
// instead of adding an instruction to strip it.
test("U+FEFF is legacy JavaScript whitespace and not Unicode White_Space", () => {
  const feff = "\uFEFF";
  assert.equal(/\p{White_Space}/u.test(feff), false);
  assert.equal(/\s/u.test(feff), true);
  assert.equal(`${feff}ab`.trim(), "ab");
});
