'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { STATES, assertTransition } = require('../src/state');

describe('shipping tracker states', () => {
  it('exports distinct non-empty state names', () => {
    assert.ok(STATES.length > 1);
    assert.equal(new Set(STATES).size, STATES.length);
    for (const state of STATES) {
      assert.equal(typeof state, 'string');
      assert.ok(state.length > 0);
    }
    assert.ok(STATES.includes('delivered'));
  });

  it('allows a package to move from label created to picked up', () => {
    assert.equal(assertTransition('label_created', 'picked_up'), true);
  });

  it('allows a failed delivery attempt to return the package to transit', () => {
    assert.equal(assertTransition('out_for_delivery', 'in_transit'), true);
  });

  it('rejects leaving the terminal delivered state', () => {
    assert.throws(
      () => assertTransition('delivered', 'in_transit'),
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
