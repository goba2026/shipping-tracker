"use strict";

// Shipment lifecycle for a shipping tracker.
// Delivered, returned, and cancelled are terminal: nothing leaves them.
const STATES = [
  "created",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "exception",
  "delivered",
  "returned",
  "cancelled",
];

const ALLOWED = {
  created: ["picked_up", "cancelled"],
  picked_up: ["in_transit", "exception"],
  in_transit: ["out_for_delivery", "exception", "returned"],
  out_for_delivery: ["delivered", "exception"],
  exception: ["in_transit", "returned", "cancelled"],
  delivered: [],
  returned: [],
  cancelled: [],
};

function assertTransition(from, to) {
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, from)) {
    throw new Error(`Unknown shipment state: ${from}`);
  }
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, to)) {
    throw new Error(`Unknown shipment state: ${to}`);
  }
  if (from === to || !ALLOWED[from].includes(to)) {
    throw new Error(`Transition from ${from} to ${to} is not allowed`);
  }
  return true;
}

module.exports = { STATES, assertTransition };
