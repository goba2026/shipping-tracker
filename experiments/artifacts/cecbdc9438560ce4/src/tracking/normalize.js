'use strict';

/**
 * Normalize a tracking number by stripping Unicode whitespace and line
 * terminators, then uppercasing what remains.
 *
 * @param {string} raw
 * @returns {string}
 */
function normalizeTrackingNumber(raw) {
  if (typeof raw !== 'string') {
    throw new TypeError('Tracking number must be a string');
  }

  const normalized = raw.replace(/\p{White_Space}/gu, '').toUpperCase();

  if (normalized.length === 0) {
    throw new Error('Tracking number is empty');
  }

  return normalized;
}

module.exports = { normalizeTrackingNumber };
