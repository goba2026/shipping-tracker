'use strict';

/**
 * Collapse a tracking number to a comparable canonical form.
 * Strips every Unicode White_Space character (which includes line
 * terminators) and uppercases what remains.
 *
 * @param {string} raw
 * @returns {string}
 */
function normalizeTrackingNumber(raw) {
  if (typeof raw !== 'string') {
    throw new TypeError('tracking number must be a string');
  }

  const normalized = raw.replace(/\p{White_Space}/gu, '').toUpperCase();

  if (normalized.length === 0) {
    throw new Error('tracking number is empty');
  }

  return normalized;
}

module.exports = { normalizeTrackingNumber };
