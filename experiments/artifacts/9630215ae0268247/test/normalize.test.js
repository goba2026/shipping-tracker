'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize');

describe('normalizeTrackingNumber', () => {
  it('removes surrounding whitespace', () => {
    assert.equal(
      normalizeTrackingNumber('  1z999aa10123456784\t\n'),
      '1Z999AA10123456784'
    );
  });

  it('removes internal whitespace', () => {
    assert.equal(
      normalizeTrackingNumber('1Z 999\tAA1\n0123 456784'),
      '1Z999AA10123456784'
    );
  });

  it('uppercases lowercase letters', () => {
    assert.equal(normalizeTrackingNumber('1z999aa10123456784'), '1Z999AA10123456784');
  });

  it('preserves non-whitespace characters in order', () => {
    assert.equal(normalizeTrackingNumber('ab-12 cd'), 'AB-12CD');
  });

  it('throws an Error whose message contains "empty" for empty input', () => {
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

  it('throws an Error whose message contains "empty" for whitespace-only input', () => {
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

  it('throws TypeError for a non-string input', () => {
    assert.throws(() => normalizeTrackingNumber(12345), TypeError);
    assert.throws(() => normalizeTrackingNumber(null), TypeError);
    assert.throws(() => normalizeTrackingNumber(undefined), TypeError);
    assert.throws(() => normalizeTrackingNumber({}), TypeError);
  });
});
