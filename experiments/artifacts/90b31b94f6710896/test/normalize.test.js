'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTrackingNumber } = require('../src/tracking/normalize');

describe('normalizeTrackingNumber', () => {
  it('removes surrounding whitespace and uppercases', () => {
    assert.equal(normalizeTrackingNumber('  1z999aa10123456784  '), '1Z999AA10123456784');
    assert.equal(normalizeTrackingNumber('\n\tabc\t\n'), 'ABC');
  });

  it('removes internal whitespace, including Unicode White_Space and line terminators', () => {
    assert.equal(normalizeTrackingNumber('1z 999 aa1 0123 4567 84'), '1Z999AA10123456784');
    assert.equal(normalizeTrackingNumber('ab\tc\nd'), 'ABCD');
    assert.equal(normalizeTrackingNumber('a\u00A0b\u2028c\u2029d\u0085e'), 'ABCDE');
    assert.equal(normalizeTrackingNumber('x\u3000y\u2003z'), 'XYZ');
  });

  it('uppercases lowercase letters and leaves non-whitespace characters in order', () => {
    assert.equal(normalizeTrackingNumber('abc'), 'ABC');
    assert.equal(normalizeTrackingNumber('Track-123'), 'TRACK-123');
    assert.equal(normalizeTrackingNumber('a\u200Bb'), 'A\u200BB');
    assert.equal(normalizeTrackingNumber('a\uFEFFb'), 'A\uFEFFB');
  });

  it('throws an Error containing "empty" for empty input', () => {
    assert.throws(
      () => normalizeTrackingNumber(''),
      (err) => {
        assert.ok(err instanceof Error);
        assert.ok(!(err instanceof TypeError));
        assert.match(err.message, /empty/i);
        return true;
      }
    );
  });

  it('throws an Error containing "empty" for whitespace-only input', () => {
    for (const raw of ['   ', '\t\n\r', '\u00A0\u2003\u2028', '\u000B\u000C\u0085\u3000']) {
      assert.throws(
        () => normalizeTrackingNumber(raw),
        (err) => {
          assert.ok(err instanceof Error);
          assert.ok(!(err instanceof TypeError));
          assert.match(err.message, /empty/i);
          return true;
        }
      );
    }
  });

  it('throws a TypeError for non-string input', () => {
    for (const raw of [null, undefined, 123, true, {}, [], new String('abc')]) {
      assert.throws(() => normalizeTrackingNumber(raw), TypeError);
    }
  });
});
