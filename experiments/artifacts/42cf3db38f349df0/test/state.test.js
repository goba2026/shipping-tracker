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
  });

  it('allows a package to move from pending to picked_up', () => {
    assert.equal(assertTransition('pending', 'picked_up'), true);
  });

  it('allows an in-transit package to go out for delivery', () => {
    assert.equal(assertTransition('in_transit', 'out_for_delivery'), true);
  });

  it('allows a failed delivery attempt to return to in transit', () => {
    assert.equal(assertTransition('out_for_delivery', 'in_transit'), true);
  });

  it('rejects a backward jump from in transit to pending', () => {
    assert.throws(
      () => assertTransition('in_transit', 'pending'),
      { name: 'Error' }
    );
  });

  it('rejects leaving the delivered terminal state', () => {
    assert.throws(
      () => assertTransition('delivered', 'in_transit'),
      /not allowed/
    );
  });

  it('rejects self-transitions', () => {
    for (const state of STATES) {
      assert.throws(() => assertTransition(state, state), { name: 'Error' });
    }
  });
});
