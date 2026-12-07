'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize');

describe('normalizeTrackingNumber', () => {
  it('removes surrounding whitespace and uppercases', () => {
    assert.equal(normalizeTrackingNumber('  1z999aa10123456784  '), '1Z999AA10123456784');
  });

  it('removes internal whitespace', () => {
    assert.equal(normalizeTrackingNumber('1z 999 aa\t10\n123'), '1Z999AA10123');
  });

  it('uppercases lowercase letters', () => {
    assert.equal(normalizeTrackingNumber('abCdef'), 'ABCDEF');
  });

  it('keeps non-whitespace characters in order', () => {
    assert.equal(normalizeTrackingNumber('a-b_c.1'), 'A-B_C.1');
  });

  it('removes unicode whitespace and line terminators', () => {
    assert.equal(
      normalizeTrackingNumber('ab\u00A0c\u2028d\u2029e\u3000f'),
      'ABCDEF',
    );
  });

  it('throws an Error containing "empty" for empty input', () => {
    assert.throws(
      () => normalizeTrackingNumber(''),
      (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err instanceof TypeError, false);
        assert.match(err.message, /empty/i);
        return true;
      },
    );
  });

  it('throws an Error containing "empty" for whitespace-only input', () => {
    assert.throws(
      () => normalizeTrackingNumber(' \t\n\r\u00A0\u2028'),
      (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err instanceof TypeError, false);
        assert.match(err.message, /empty/i);
        return true;
      },
    );
  });

  it('throws TypeError for a non-string input', () => {
    assert.throws(() => normalizeTrackingNumber(12345), TypeError);
    assert.throws(() => normalizeTrackingNumber(null), TypeError);
    assert.throws(() => normalizeTrackingNumber(undefined), TypeError);
    assert.throws(() => normalizeTrackingNumber({ id: '1z' }), TypeError);
  });
});
