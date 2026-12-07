'use strict';

/**
 * Strip Unicode White_Space (including line terminators) and uppercase.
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
