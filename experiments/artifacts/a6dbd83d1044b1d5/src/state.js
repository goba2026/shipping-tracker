'use strict';

// Verification lifecycle for a change under test.
// verified and rejected are terminal: nothing leaves them.
const STATES = ['draft', 'ready', 'verified', 'rejected'];

const TRANSITIONS = {
  draft: ['ready'],
  ready: ['verified', 'rejected'],
  verified: [],
  rejected: [],
};

function assertTransition(from, to) {
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, from)) {
    throw new Error(`Unknown state: ${from}`);
  }
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, to)) {
    throw new Error(`Unknown state: ${to}`);
  }
  if (from === to || !TRANSITIONS[from].includes(to)) {
    throw new Error(`Transition from ${from} to ${to} is not allowed`);
  }
  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
