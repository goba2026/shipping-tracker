'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { STATES, assertTransition } = require('../src/state');

describe('shipping tracker state', () => {
  it('exports distinct non-empty shipment states', () => {
    assert.ok(Array.isArray(STATES));
    assert.ok(STATES.length >= 2);
    assert.equal(new Set(STATES).size, STATES.length);
    for (const state of STATES) {
      assert.equal(typeof state, 'string');
      assert.ok(state.length > 0);
    }
    assert.ok(STATES.includes('delivered'));
    assert.ok(STATES.includes('returned'));
  });

  it('allows a shipment to move from label created to picked up', () => {
    assert.equal(assertTransition('label_created', 'picked_up'), true);
  });

  it('allows transit, delivery, and exception recovery', () => {
    assert.equal(assertTransition('picked_up', 'in_transit'), true);
    assert.equal(assertTransition('in_transit', 'out_for_delivery'), true);
    assert.equal(assertTransition('out_for_delivery', 'delivered'), true);
    assert.equal(assertTransition('in_transit', 'exception'), true);
    assert.equal(assertTransition('exception', 'in_transit'), true);
    assert.equal(assertTransition('exception', 'returned'), true);
  });

  it('rejects leaving the delivered terminal state', () => {
    assert.throws(
      () => assertTransition('delivered', 'in_transit'),
      { name: 'Error' },
    );
  });

  it('rejects leaving the returned terminal state', () => {
    assert.throws(
      () => assertTransition('returned', 'picked_up'),
      { name: 'Error' },
    );
  });

  it('rejects self-transitions', () => {
    assert.throws(
      () => assertTransition('in_transit', 'in_transit'),
      { name: 'Error' },
    );
  });
});
