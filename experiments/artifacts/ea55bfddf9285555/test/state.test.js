"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { STATES, assertTransition } = require("../src/state.js");

test("STATES are distinct non-empty shipment statuses", () => {
  assert.ok(Array.isArray(STATES));
  assert.ok(STATES.length > 1);
  assert.equal(new Set(STATES).size, STATES.length);
  for (const state of STATES) {
    assert.equal(typeof state, "string");
    assert.ok(state.length > 0);
  }
  assert.ok(STATES.includes("delivered"));
});

test("allows a shipment to move from created to picked_up", () => {
  assert.equal(assertTransition("created", "picked_up"), true);
});

test("allows the last mile handoff and a completed delivery", () => {
  assert.equal(assertTransition("in_transit", "out_for_delivery"), true);
  assert.equal(assertTransition("out_for_delivery", "delivered"), true);
});

test("rejects a transition out of the terminal delivered state", () => {
  assert.throws(
    () => assertTransition("delivered", "in_transit"),
    { name: "Error" }
  );
});

test("rejects a self-transition", () => {
  assert.throws(
    () => assertTransition("in_transit", "in_transit"),
    { name: "Error" }
  );
});
