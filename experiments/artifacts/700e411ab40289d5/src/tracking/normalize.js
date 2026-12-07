'use strict';

/**
 * Strip Unicode White_Space and line terminators, then uppercase.
 * @param {string} raw
 * @returns {string}
 */
function normalizeTrackingNumber(raw) {
  if (typeof raw !== 'string') {
    throw new TypeError('tracking number must be a string');
  }

  // \p{White_Space} is the Unicode White_Space property, which already
  // includes every line terminator (LF, CR, LS, PS) plus other spaces.
  const normalized = raw.replace(/\p{White_Space}/gu, '').toUpperCase();

  if (normalized.length === 0) {
    throw new Error('tracking number is empty');
  }

  return normalized;
}

module.exports = { normalizeTrackingNumber };
