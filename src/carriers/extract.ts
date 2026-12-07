import { detectCarriers, normalizeNumber } from './detect';

const OK_SHAPE = /^[A-Z0-9]{5,40}$/;
const hasDigit = (s: string) => /\d/.test(s);

/**
 * Pull the first tracking number out of pasted text, which may be a bare
 * number, a spaced-out number, or a sentence from an email ("Your parcel
 * 1Z999AA10123456784 has shipped"). Returns the normalized number or null.
 */
export function extractTrackingNumber(text: string): string | null {
  const t = (text ?? '').trim().slice(0, 2000);
  if (!t) return null;

  const tokens = t.split(/[\s,;:()<>"'`\[\]{}|/?&=#.!]+/).filter(Boolean);

  // 1. The whole paste is the number: one token, or short groups like "1Z 999 AA1 0123 456 784".
  const whole = normalizeNumber(t);
  if (OK_SHAPE.test(whole) && hasDigit(whole)) {
    if (tokens.length === 1) return whole;
    const grouped = tokens.length <= 12 && tokens.every((x) => x.replace(/[-‐-―]/g, '').length <= 5);
    if (grouped && detectCarriers(whole).candidates.length > 0) return whole;
  }

  // 2. A single word of the text that a known carrier format recognises.
  const normalized = tokens.map((x) => normalizeNumber(x));
  const known = normalized.find((n) => n.length >= 8 && OK_SHAPE.test(n) && hasDigit(n) && detectCarriers(n).candidates.length > 0);
  if (known) return known;

  // 3. Spaced digits spread over several words (e.g. "9400 1000 0000 0000 0000 00" inside a sentence).
  const run = /(?:\d[\s-]?){10,40}/.exec(t);
  if (run) {
    const n = normalizeNumber(run[0]);
    if (OK_SHAPE.test(n) && detectCarriers(n).candidates.length > 0) return n;
  }

  // 4. Fall back to a long word that mixes letters and digits (looks like an ID, not a word).
  const loose = normalized.find((n) => n.length >= 10 && OK_SHAPE.test(n) && hasDigit(n) && /[A-Z]/.test(n));
  return loose ?? null;
}
