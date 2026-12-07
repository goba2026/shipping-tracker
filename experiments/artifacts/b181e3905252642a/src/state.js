'use strict';

// Shipment lifecycle for a shipping tracker.
// delivered and returned have no outbound edges and are terminal.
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
  const allowed = Object.prototype.hasOwnProperty.call(TRANSITIONS, from)
    ? TRANSITIONS[from]
    : null;

  if (!allowed || !allowed.includes(to)) {
    throw new Error(`Transition from "${from}" to "${to}" is not allowed`);
  }

  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
