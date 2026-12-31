/** The three states a gate can be in. */
export declare const GATE_STATES: Readonly<{ LOCKED: 'LOCKED'; OPENED: 'OPENED'; ADMIN: 'ADMIN' }>;
export type GateState = 'LOCKED' | 'OPENED' | 'ADMIN';

/** U+2063 INVISIBLE SEPARATOR, between a key's three parts. */
export declare const GATE_SEPARATOR: string;

/** The three least significant digits of `from + to` (epoch seconds), zero-padded. */
export declare function gateChecksum(from: number, to: number): string;

/**
 * A key valid from `from` until `to`: a Date or epoch milliseconds each.
 * @throws RangeError for an invalid time, or `to` not after `from`
 */
export declare function makeGateKey(from: Date | number, to: Date | number): string;

/** The window a key opens, in epoch seconds, or null if malformed or its checksum fails. */
export declare function readGateKey(key: string): { from: number; to: number } | null;

/** Whether a key opens the gate at `now` (a Date or epoch milliseconds; default now). */
export declare function checkGateKey(
  key: string,
  now?: Date | number
): 'valid' | 'malformed' | 'early' | 'expired';
