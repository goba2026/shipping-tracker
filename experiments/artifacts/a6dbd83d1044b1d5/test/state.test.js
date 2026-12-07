'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STATES, assertTransition } = require('../src/state.js');

test('STATES are distinct non-empty strings', () => {
  assert.ok(Array.isArray(STATES));
  assert.ok(STATES.length > 1);
  assert.equal(new Set(STATES).size, STATES.length);
  for (const state of STATES) {
    assert.equal(typeof state, 'string');
    assert.ok(state.length > 0);
  }
});

test('allows a draft change to become ready', () => {
  assert.equal(assertTransition('draft', 'ready'), true);
});

test('allows a ready change to be verified', () => {
  assert.equal(assertTransition('ready', 'verified'), true);
});

test('rejects a transition out of the terminal verified state', () => {
  assert.throws(() => assertTransition('verified', 'draft'), Error);
});

test('rejects a self-transition', () => {
  assert.throws(() => assertTransition('ready', 'ready'), Error);
});

test('rejects moving backward from ready to draft', () => {
  assert.throws(() => assertTransition('ready', 'draft'), Error);
});
