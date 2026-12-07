'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize.js');

test('removes surrounding whitespace', () => {
  assert.equal(normalizeTrackingNumber('  1Z999AA10123456784  '), '1Z999AA10123456784');
  assert.equal(normalizeTrackingNumber('\t\nabc\r\n'), 'ABC');
});

test('removes internal whitespace', () => {
  assert.equal(normalizeTrackingNumber('1Z 999 AA1 012 345 6784'), '1Z999AA10123456784');
  assert.equal(normalizeTrackingNumber('ab\tc\nd\re'), 'ABCDE');
  assert.equal(normalizeTrackingNumber('ab\u00A0cd\u2028ef\u2029gh'), 'ABCDEFGH');
});

test('uppercases lowercase letters', () => {
  assert.equal(normalizeTrackingNumber('1z999aa10123456784'), '1Z999AA10123456784');
  assert.equal(normalizeTrackingNumber('  mixed Case 99  '), 'MIXEDCASE99');
});

test('preserves non-whitespace characters in order', () => {
  assert.equal(normalizeTrackingNumber('a-b_c.d/e'), 'A-B_C.D/E');
  assert.equal(normalizeTrackingNumber('ab\uFEFFcd'), 'AB\uFEFFCD');
});

test('throws Error containing "empty" for empty input', () => {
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

test('throws Error containing "empty" for whitespace-only input', () => {
  for (const raw of [' ', ' \t\n\r ', '\u00A0\u2003\u2028\u2029', '\u000B\u000C\u0085']) {
    assert.throws(
      () => normalizeTrackingNumber(raw),
      (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err instanceof TypeError, false);
        assert.match(err.message, /empty/i);
        return true;
      }
    );
  }
});

test('throws TypeError for non-string input', () => {
  for (const raw of [123, null, undefined, {}, [], true, Symbol('x')]) {
    assert.throws(() => normalizeTrackingNumber(raw), TypeError);
  }
});
