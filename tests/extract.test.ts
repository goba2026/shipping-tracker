import { describe, expect, it } from 'vitest';
import { extractTrackingNumber } from '../src/carriers/extract';

describe('extractTrackingNumber', () => {
  it.each([
    ['1Z999AA10123456784', '1Z999AA10123456784'],
    ['  1z 999 aa1 0123 456 784  ', '1Z999AA10123456784'],
    ['9400 1000 0000 0000 0000 00', '9400100000000000000000'],
    ['9400-1000-0000-0000-0000-00', '9400100000000000000000'],
    ['TBA000000000123', 'TBA000000000123'],
    ['EE123456785GB', 'EE123456785GB'],
    ['Your parcel 1Z999AA10123456784 has shipped!', '1Z999AA10123456784'],
    ['Tracking number: TBA000000000123 (Amazon)', 'TBA000000000123'],
    ['Track it here -> 9400100000000000000000.', '9400100000000000000000'],
    ['Order #5512 shipped. Tracking: 9400 1000 0000 0000 0000 00 arriving Tuesday', '9400100000000000000000'],
    ['420 12345 9400 0000 0000 0000 0000 00', '9400000000000000000000'],
    ['https://example.test/track?num=1Z999AA10123456784', '1Z999AA10123456784'],
  ])('%j -> %s', (input, expected) => {
    expect(extractTrackingNumber(input)).toBe(expected);
  });

  it.each([
    [''],
    ['   '],
    ['hello'],
    ['Your order has shipped and is on the way'],
    ['Call me at 555 1234'],
    ['abc'],
    ['x'.repeat(100)],
  ])('%j -> null', (input) => {
    expect(extractTrackingNumber(input)).toBeNull();
  });

  it('does not mistake a few words and numbers for one number', () => {
    expect(extractTrackingNumber('Order 12 now')).toBeNull();
    expect(extractTrackingNumber('Go 1234 to 5678')).toBeNull();
  });

  it('copes with very long text', () => {
    expect(extractTrackingNumber('word '.repeat(5000) + ' 1Z999AA10123456784')).toBeNull(); // beyond the first 2000 chars
    expect(extractTrackingNumber('word '.repeat(50) + ' 1Z999AA10123456784')).toBe('1Z999AA10123456784');
  });
});
