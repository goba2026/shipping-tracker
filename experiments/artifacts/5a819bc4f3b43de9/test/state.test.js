'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { STATES, assertTransition } = require('../src/state.js');

test('STATES lists distinct non-empty strings', () => {
  assert.ok(Array.isArray(STATES));
  assert.ok(STATES.length > 1);
  assert.equal(new Set(STATES).size, STATES.length);
  for (const state of STATES) {
    assert.equal(typeof state, 'string');
    assert.ok(state.length > 0);
  }
});

test('allows a draft record to move into review', () => {
  assert.equal(assertTransition('draft', 'review'), true);
});

test('rejects a transition out of the terminal published state', () => {
  assert.throws(() => assertTransition('published', 'draft'), Error);
});

test('rejects self-transitions', () => {
  for (const state of STATES) {
    assert.throws(() => assertTransition(state, state), Error);
  }
});

test('rejects every outbound transition from each terminal state', () => {
  for (const terminal of ['published', 'archived']) {
    for (const target of STATES) {
      assert.throws(() => assertTransition(terminal, target), Error);
    }
  }
});
