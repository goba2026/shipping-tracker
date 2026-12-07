'use strict';

/**
 * Shipment lifecycle for a shipping tracker.
 * `delivered` and `returned` are terminal: a package that has
 * arrived or been sent back cannot move again.
 */
const STATES = [
  'pending',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'returned',
];

const TRANSITIONS = {
  pending: new Set(['picked_up']),
  picked_up: new Set(['in_transit']),
  in_transit: new Set(['out_for_delivery', 'returned']),
  out_for_delivery: new Set(['delivered', 'in_transit']),
  delivered: new Set(),
  returned: new Set(),
};

/**
 * @param {string} from
 * @param {string} to
 * @returns {true}
 */
function assertTransition(from, to) {
  const allowed = TRANSITIONS[from];
  if (!allowed || !allowed.has(to)) {
    throw new Error(`Transition from "${from}" to "${to}" is not allowed`);
  }
  return true;
}

module.exports = {
  STATES,
  assertTransition,
};
