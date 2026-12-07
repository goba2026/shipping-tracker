'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize');

test('removes surrounding whitespace and uppercases', () => {
  assert.equal(
    normalizeTrackingNumber('  1z999aa10123456784  '),
    '1Z999AA10123456784'
  );
});

test('removes internal whitespace', () => {
  assert.equal(
    normalizeTrackingNumber('1Z 999\tAA\n1012 3456'),
    '1Z999AA10123456'
  );
});

test('uppercases lowercase letters', () => {
  assert.equal(normalizeTrackingNumber('abc123xyz'), 'ABC123XYZ');
});

test('throws an Error containing "empty" for empty input', () => {
  assert.throws(() => normalizeTrackingNumber(''), {
    name: 'Error',
    message: /empty/i,
  });
});

test('throws an Error containing "empty" for whitespace-only input', () => {
  assert.throws(
    () => normalizeTrackingNumber(' \t\n\r\u00A0\u0085\u2028\u2029\u3000'),
    {
      name: 'Error',
      message: /empty/i,
    }
  );
});

test('throws a TypeError for non-string input', () => {
  assert.throws(() => normalizeTrackingNumber(12345), TypeError);
  assert.throws(() => normalizeTrackingNumber(null), TypeError);
  assert.throws(() => normalizeTrackingNumber(undefined), TypeError);
  assert.throws(() => normalizeTrackingNumber({ id: '1z' }), TypeError);
});

test('removes unicode whitespace and line terminators wherever they appear', () => {
  const raw = '\u0085ab\u2003cd\u3000ef\u2028gh\u000B\u2029';
  assert.equal(normalizeTrackingNumber(raw), 'ABCDEFGH');
});

test('preserves non-whitespace characters in order', () => {
  assert.equal(normalizeTrackingNumber('a-b_c.d/e'), 'A-B_C.D/E');
});
