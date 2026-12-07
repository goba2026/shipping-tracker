'use strict';

// Shipment lifecycle for a shipping tracker.
// `delivered` and `returned` are terminal: a package cannot leave those states.
const STATES = [
  'label_created',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'returned',
];

const TRANSITIONS = {
  label_created: ['picked_up'],
  picked_up: ['in_transit'],
  in_transit: ['out_for_delivery', 'returned'],
  out_for_delivery: ['delivered', 'in_transit'],
  delivered: [],
  returned: [],
};

function assertTransition(from, to) {
  if (typeof from !== 'string' || typeof to !== 'string' || from.length === 0 || to.length === 0) {
    throw new Error('Transition states must be non-empty strings');
  }
  if (from === to) {
    throw new Error(`Self-transition is not allowed: ${from}`);
  }
  const allowed = TRANSITIONS[from];
  if (!allowed || !allowed.includes(to)) {
    throw new Error(`Transition from ${from} to ${to} is not allowed`);
  }
  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
