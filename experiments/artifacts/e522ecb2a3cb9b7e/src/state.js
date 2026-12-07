'use strict';

// Lifecycle of a tracked shipment. Delivered and returned have no outbound edges.
const STATES = [
  'label_created',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'exception',
  'returned',
];

const TRANSITIONS = {
  label_created: ['picked_up'],
  picked_up: ['in_transit'],
  in_transit: ['out_for_delivery', 'exception'],
  out_for_delivery: ['delivered', 'exception'],
  delivered: [],
  exception: ['in_transit', 'returned'],
  returned: [],
};

function assertTransition(from, to) {
  const knownFrom = Object.prototype.hasOwnProperty.call(TRANSITIONS, from);
  const knownTo = STATES.includes(to);
  if (!knownFrom || !knownTo || from === to || !TRANSITIONS[from].includes(to)) {
    throw new Error(`Transition from ${String(from)} to ${String(to)} is not allowed`);
  }
  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
