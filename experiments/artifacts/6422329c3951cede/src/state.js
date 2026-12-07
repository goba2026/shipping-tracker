'use strict';

// Shipment lifecycle for a shipping tracker.
// delivered and returned are terminal: a finished shipment does not move again.
const STATES = [
  'label_created',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'exception',
  'delivered',
  'returned',
];

const TRANSITIONS = {
  label_created: ['picked_up'],
  picked_up: ['in_transit'],
  in_transit: ['out_for_delivery', 'exception'],
  out_for_delivery: ['delivered', 'exception'],
  exception: ['in_transit', 'returned'],
  delivered: [],
  returned: [],
};

function assertTransition(from, to) {
  const next = TRANSITIONS[from];
  if (!next || !next.includes(to)) {
    throw new Error(`Transition from "${from}" to "${to}" is not allowed`);
  }
  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
