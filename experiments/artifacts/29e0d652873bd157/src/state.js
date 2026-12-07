'use strict';

// Work item lifecycle for this repository.
// succeeded, failed, and cancelled have no outbound transitions.
const STATES = Object.freeze([
  'created',
  'running',
  'succeeded',
  'failed',
  'cancelled',
]);

const TRANSITIONS = Object.freeze({
  created: Object.freeze(['running', 'cancelled']),
  running: Object.freeze(['succeeded', 'failed', 'cancelled']),
  succeeded: Object.freeze([]),
  failed: Object.freeze([]),
  cancelled: Object.freeze([]),
});

const allowed = new Map(
  Object.entries(TRANSITIONS).map(([from, tos]) => [from, new Set(tos)]),
);

function assertTransition(from, to) {
  const next = allowed.get(from);
  if (!next || !next.has(to) || from === to) {
    throw new Error(`Illegal transition: ${String(from)} -> ${String(to)}`);
  }
  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
