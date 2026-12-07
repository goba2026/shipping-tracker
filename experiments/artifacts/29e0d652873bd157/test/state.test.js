'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { STATES, assertTransition } = require('../src/state');

describe('state transitions', () => {
  it('exports distinct non-empty states', () => {
    assert.ok(Array.isArray(STATES));
    assert.ok(STATES.length > 1);
    assert.equal(new Set(STATES).size, STATES.length);
    for (const state of STATES) {
      assert.equal(typeof state, 'string');
      assert.ok(state.length > 0);
    }
  });

  it('allows created to move to running', () => {
    assert.equal(assertTransition('created', 'running'), true);
  });

  it('rejects a transition that skips running', () => {
    assert.throws(
      () => assertTransition('created', 'succeeded'),
      Error,
    );
  });

  it('rejects self-transitions', () => {
    for (const state of STATES) {
      assert.throws(() => assertTransition(state, state), Error);
    }
  });

  it('treats succeeded as terminal', () => {
    assert.ok(STATES.includes('succeeded'));
    for (const state of STATES) {
      assert.throws(() => assertTransition('succeeded', state), Error);
    }
  });
});
