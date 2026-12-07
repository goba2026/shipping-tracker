"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { median, mean, shouldKeepLarger, primaryScore } = require("../policy/prune-rule");

test("median", () => {
  assert.equal(median([1, 9, 10]), 9);
  assert.equal(median([4, 6, 4]), 4);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test("larger instruction set is kept only when it leads by at least 2", () => {
  assert.equal(shouldKeepLarger(10, 8), true);
  assert.equal(shouldKeepLarger(9.5, 6.5), true);
  assert.equal(shouldKeepLarger(9.5, 8), false);
  assert.equal(shouldKeepLarger(8, 8), false);
  assert.equal(shouldKeepLarger(7, 9), false);
  assert.equal(shouldKeepLarger(null, 0), false);
});

test("primary score averages the per-task medians", () => {
  assert.equal(primaryScore([9, 10]), 9.5);
  assert.equal(mean([9, 4]), 6.5);
});
