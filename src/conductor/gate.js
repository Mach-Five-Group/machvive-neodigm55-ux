/**
 * Demo-gate keys: the rules behind `<neodigm-demo-gate>`, with no DOM, so a
 * build step or a script can mint keys too.
 *
 * A key is two epoch timestamps in seconds, From and To, and a three-digit
 * checksum, joined by U+2063 INVISIBLE SEPARATOR:
 *
 *   1767225600 · 1767830400 · 000      (the dots stand for the separator)
 *
 * The checksum is the three least significant digits of From + To. It catches
 * a mistyped key; it is not a secret, and a gate built on it keeps out a
 * casual visitor, not someone who reads the page's source.
 */

/** The three states a gate can be in. */
export const GATE_STATES = Object.freeze({ LOCKED: 'LOCKED', OPENED: 'OPENED', ADMIN: 'ADMIN' });

/** U+2063 INVISIBLE SEPARATOR, written as an escape: never paste it. */
export const GATE_SEPARATOR = '\u2063';

/** Epoch seconds from a Date, or from milliseconds. NaN if neither. */
function seconds(t) {
  const ms = t instanceof Date ? t.getTime() : typeof t === 'number' ? t : NaN;
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : NaN;
}

/** The three least significant digits of `from + to`, zero-padded. */
export function gateChecksum(from, to) {
  return String((from + to) % 1000).padStart(3, '0');
}

/**
 * A key valid from `from` until `to`.
 *
 * @param {Date | number} from a Date, or epoch milliseconds
 * @param {Date | number} to the same; must be later than `from`
 * @returns {string}
 * @throws {RangeError} for an invalid time, or `to` not after `from`
 */
export function makeGateKey(from, to) {
  const a = seconds(from);
  const b = seconds(to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0) throw new RangeError('makeGateKey: invalid time');
  if (b <= a) throw new RangeError('makeGateKey: To must be later than From');
  return [a, b, gateChecksum(a, b)].join(GATE_SEPARATOR);
}

/**
 * The window a key opens, in epoch seconds, or null if it is malformed or its
 * checksum does not match.
 *
 * Lenient about the separator, because an invisible character is exactly what
 * a chat app or an email client strips: any run of non-digits separates, and
 * a 23-digit key with no separators at all splits 10, 10, 3, the widths of
 * epoch seconds until the year 2286.
 *
 * @param {string} key
 * @returns {{ from: number, to: number } | null}
 */
export function readGateKey(key) {
  const text = String(key ?? '').trim();
  const parts = /^\d{23}$/.test(text)
    ? [text.slice(0, 10), text.slice(10, 20), text.slice(20)]
    : text.split(/\D+/);
  if (parts.length !== 3 || !parts.every((p) => /^\d+$/.test(p))) return null;
  const from = Number(parts[0]);
  const to = Number(parts[1]);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to <= from) return null;
  return gateChecksum(from, to) === parts[2] ? { from, to } : null;
}

/**
 * Whether a key opens the gate at `now`.
 *
 * @param {string} key
 * @param {Date | number} [now] a Date, or epoch milliseconds
 * @returns {'valid' | 'malformed' | 'early' | 'expired'}
 */
export function checkGateKey(key, now = Date.now()) {
  const window = readGateKey(key);
  if (!window) return 'malformed';
  const t = seconds(now);
  if (t < window.from) return 'early';
  if (t >= window.to) return 'expired';
  return 'valid';
}
