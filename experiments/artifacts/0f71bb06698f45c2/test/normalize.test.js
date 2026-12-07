'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize');

describe('normalizeTrackingNumber', () => {
  it('removes surrounding whitespace', () => {
    assert.equal(
      normalizeTrackingNumber('  1Z999AA10123456784\t'),
      '1Z999AA10123456784'
    );
    assert.equal(
      normalizeTrackingNumber('\n\r9400111899223856927640\n'),
      '9400111899223856927640'
    );
    assert.equal(
      normalizeTrackingNumber('\u00A0\u3000ABC123\u2028'),
      'ABC123'
    );
  });

  it('removes internal whitespace', () => {
    assert.equal(
      normalizeTrackingNumber('1Z 999 AA1 012 345 6784'),
      '1Z999AA10123456784'
    );
    assert.equal(normalizeTrackingNumber('94\t0011\n1899'), '9400111899');
    assert.equal(
      normalizeTrackingNumber('AB\u00A0CD\u2003EF\u2029GH'),
      'ABCDEFGH'
    );
  });

  it('uppercases lowercase letters', () => {
    assert.equal(normalizeTrackingNumber('1z999aa10123456784'), '1Z999AA10123456784');
    assert.equal(normalizeTrackingNumber('abc'), 'ABC');
  });

  it('keeps non-whitespace characters in order', () => {
    assert.equal(normalizeTrackingNumber(' a-b/c.d_e '), 'A-B/C.D_E');
  });

  it('throws an Error containing "empty" for empty input', () => {
    assert.throws(
      () => normalizeTrackingNumber(''),
      (err) => {
        assert.equal(err instanceof TypeError, false);
        assert.equal(err instanceof Error, true);
        assert.match(err.message, /empty/i);
        return true;
      }
    );
  });

  it('throws an Error containing "empty" for whitespace-only input', () => {
    assert.throws(
      () => normalizeTrackingNumber(' \t\n\r\u00A0\u2028\u2029'),
      (err) => {
        assert.equal(err instanceof TypeError, false);
        assert.equal(err instanceof Error, true);
        assert.match(err.message, /empty/i);
        return true;
      }
    );
  });

  it('throws a TypeError for non-string input', () => {
    for (const value of [null, undefined, 42, true, {}, [], Symbol('x')]) {
      assert.throws(() => normalizeTrackingNumber(value), TypeError);
    }
  });
});
