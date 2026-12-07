'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STATES, assertTransition } = require('../src/state');

test('STATES lists distinct non-empty shipment statuses', () => {
  assert.ok(Array.isArray(STATES));
  assert.ok(STATES.length > 1);
  assert.equal(new Set(STATES).size, STATES.length);
  for (const state of STATES) {
    assert.equal(typeof state, 'string');
    assert.ok(state.length > 0);
  }
  assert.ok(STATES.includes('delivered'));
});

test('allows a shipment to move from label_created to picked_up', () => {
  assert.equal(assertTransition('label_created', 'picked_up'), true);
});

test('allows a shipment to be delivered from out_for_delivery', () => {
  assert.equal(assertTransition('out_for_delivery', 'delivered'), true);
});

test('rejects a transition out of the terminal delivered state', () => {
  assert.throws(
    () => assertTransition('delivered', 'in_transit'),
    { name: 'Error' }
  );
});

test('rejects self-transitions', () => {
  assert.throws(
    () => assertTransition('in_transit', 'in_transit'),
    { name: 'Error' }
  );
});
