'use strict';

// Record lifecycle for this repository. A record is drafted, reviewed,
// then either published or archived. Published and archived are terminal.
const STATES = ['draft', 'review', 'published', 'archived'];

const TRANSITIONS = {
  draft: ['review', 'archived'],
  review: ['draft', 'published', 'archived'],
  published: [],
  archived: [],
};

function assertTransition(from, to) {
  const allowed = Object.prototype.hasOwnProperty.call(TRANSITIONS, from)
    ? TRANSITIONS[from]
    : null;

  if (allowed === null || !allowed.includes(to)) {
    throw new Error(`Transition from ${String(from)} to ${String(to)} is not allowed`);
  }

  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
