'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STATES, assertTransition } = require('../src/state');

test('STATES are distinct non-empty strings', () => {
  assert.ok(Array.isArray(STATES));
  assert.ok(STATES.length > 1);
  for (const state of STATES) {
    assert.equal(typeof state, 'string');
    assert.ok(state.length > 0);
  }
  assert.equal(new Set(STATES).size, STATES.length);
});

test('allows a shipment to move from label_created to picked_up', () => {
  assert.equal(assertTransition('label_created', 'picked_up'), true);
});

test('allows in_transit to out_for_delivery', () => {
  assert.equal(assertTransition('in_transit', 'out_for_delivery'), true);
});

test('rejects leaving the terminal delivered state', () => {
  assert.throws(
    () => assertTransition('delivered', 'in_transit'),
    Error,
  );
});

test('rejects self-transitions', () => {
  assert.throws(
    () => assertTransition('in_transit', 'in_transit'),
    Error,
  );
});

test('rejects an unknown transition', () => {
  assert.throws(
    () => assertTransition('label_created', 'delivered'),
    Error,
  );
});
