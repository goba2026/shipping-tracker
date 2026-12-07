'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize.js');

test('removes surrounding whitespace', () => {
  assert.equal(normalizeTrackingNumber('  1Z999AA10123456784\t\n'), '1Z999AA10123456784');
  assert.equal(normalizeTrackingNumber('\r\n\t 9400111899223856927642 \t'), '9400111899223856927642');
});

test('removes internal whitespace', () => {
  assert.equal(normalizeTrackingNumber('1Z 999 AA1 012 345 6784'), '1Z999AA10123456784');
  assert.equal(normalizeTrackingNumber('9400\t1118\n9922\r3856 927642'), '9400111899223856927642');
  assert.equal(normalizeTrackingNumber('1Z\u00A0999\u3000AA\u2028X\u2029Y'), '1Z999AAXY');
  assert.equal(normalizeTrackingNumber('AB\u0085CD'), 'ABCD');
});

test('uppercases lowercase letters', () => {
  assert.equal(normalizeTrackingNumber('1z999aa10123456784'), '1Z999AA10123456784');
  assert.equal(normalizeTrackingNumber('ab-12cd'), 'AB-12CD');
});

test('preserves non-whitespace characters in order', () => {
  assert.equal(normalizeTrackingNumber('a b-c_d.e/f'), 'AB-C_D.E/F');
  assert.equal(normalizeTrackingNumber('\uFEFF1z\u200B999'), '\uFEFF1Z\u200B999');
});

test('throws Error containing "empty" for empty input', () => {
  assert.throws(
    () => normalizeTrackingNumber(''),
    {
      name: 'Error',
      message: /empty/i,
    },
  );
});

test('throws Error containing "empty" for whitespace-only input', () => {
  assert.throws(
    () => normalizeTrackingNumber(' \t\n\r\u00A0\u3000\u2028\u2029\u0085'),
    {
      name: 'Error',
      message: /empty/i,
    },
  );
});

test('throws TypeError for non-string input', () => {
  assert.throws(() => normalizeTrackingNumber(123), TypeError);
  assert.throws(() => normalizeTrackingNumber(null), TypeError);
  assert.throws(() => normalizeTrackingNumber(undefined), TypeError);
  assert.throws(() => normalizeTrackingNumber({}), TypeError);
  assert.throws(() => normalizeTrackingNumber(['1Z999']), TypeError);
});
