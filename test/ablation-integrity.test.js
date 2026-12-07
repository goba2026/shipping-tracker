"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { median, primaryScore, shouldKeepLarger } = require("../policy/prune-rule");

const root = path.resolve(__dirname, "..");
const results = require("../experiments/results.json");
const grader = path.join(root, "experiments/grade.mjs");

function sha256(file) {
  const { createHash } = require("node:crypto");
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

test("frozen grader and pre-registration hashes", () => {
  assert.equal(sha256(grader), results.grade_mjs_sha256);
  assert.equal(sha256(path.join(root, "experiments/preregistration.json")), results.preregistration_sha256);
  assert.equal(results.preregistration_sha256, "7c3e02c32ceed166309e2a9f927f376e69fc8cd58abf69e30eb5cd41fd803b2b");
  assert.equal(results.grade_mjs_sha256, "06273f3d46dea6a40215e2aa02e91dd5348c6f0e2adf1e25ad7554030371fc6b");
  const prereg = require("../experiments/preregistration.json");
  assert.equal(sha256(path.join(root, "experiments/check-grader.mjs")), prereg.artifact_hashes["test-grader.mjs"]);
});

test("regrading committed artifacts reproduces the scorecard", { timeout: 120000 }, () => {
  assert.equal(results.runs.length, 18);
  for (const run of results.runs) {
    const workspace = path.join(root, "experiments/artifacts", run.id);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const proc = spawnSync(process.execPath, [grader, workspace, run.task], { encoding: "utf8", env });
    assert.equal(proc.status, 0, proc.stderr);
    const graded = JSON.parse(proc.stdout);
    assert.equal(graded.score, run.probe_score, run.id);
    for (const probe of graded.probes) {
      const recorded = run.probes.find((item) => item.id === probe.id);
      assert.equal(probe.pass, recorded.pass, `${run.id} ${probe.id}`);
    }
  }
});

test("pre-registered rule keeps the README", () => {
  const byCondition = {};
  for (const condition of ["A_full", "B_domain", "C_minimal"]) {
    const taskMedians = ["task1", "task2"].map((task) =>
      median(results.runs.filter((run) => run.condition === condition && run.task === task).map((run) => run.probe_score)),
    );
    byCondition[condition] = primaryScore(taskMedians);
    assert.equal(byCondition[condition], results.decision.primary[condition].primary);
  }
  assert.equal(shouldKeepLarger(byCondition.A_full, byCondition.C_minimal), true);
  assert.equal(results.decision.keep_larger, true);
  assert.deepEqual(results.decision.deleted, []);
  assert.equal(byCondition.A_full - byCondition.C_minimal, 3);
});
