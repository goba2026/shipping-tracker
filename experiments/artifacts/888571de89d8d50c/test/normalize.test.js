'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize.js');

test('removes surrounding whitespace and uppercases', () => {
  assert.equal(
    normalizeTrackingNumber('  1z999aa10123456784  '),
    '1Z999AA10123456784'
  );
  assert.equal(normalizeTrackingNumber('\t\nabc\r\n'), 'ABC');
});

test('removes internal whitespace, including line terminators', () => {
  assert.equal(
    normalizeTrackingNumber('1z 999\taa\n1012\r3456784'),
    '1Z999AA10123456784'
  );
  assert.equal(
    normalizeTrackingNumber('ab\u00a0cd\u0085ef\u2028gh\u2029ij\u3000kl'),
    'ABCDEFGHIJKL'
  );
});

test('uppercases lowercase letters and keeps non-whitespace characters in order', () => {
  assert.equal(normalizeTrackingNumber('abc123xyz'), 'ABC123XYZ');
  assert.equal(normalizeTrackingNumber('a-b_c.d/e'), 'A-B_C.D/E');
});

test('throws an Error containing "empty" for empty input', () => {
  assert.throws(
    () => normalizeTrackingNumber(''),
    (err) => {
      assert.ok(err instanceof Error);
      assert.equal(err instanceof TypeError, false);
      assert.match(err.message, /empty/i);
      return true;
    }
  );
});

test('throws an Error containing "empty" for whitespace-only input', () => {
  assert.throws(
    () => normalizeTrackingNumber(' \t\n\r\u00a0\u2028'),
    (err) => {
      assert.ok(err instanceof Error);
      assert.equal(err instanceof TypeError, false);
      assert.match(err.message, /empty/i);
      return true;
    }
  );
});

test('throws TypeError for non-string input', () => {
  assert.throws(() => normalizeTrackingNumber(12345), TypeError);
  assert.throws(() => normalizeTrackingNumber(null), TypeError);
  assert.throws(() => normalizeTrackingNumber(undefined), TypeError);
  assert.throws(() => normalizeTrackingNumber({ id: 'abc' }), TypeError);
});
