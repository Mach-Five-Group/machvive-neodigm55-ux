import type { GateState } from '../../conductor/gate.js';

export interface DemoGateStateDetail {
  state: GateState;
}

export interface DemoGateKeyDetail {
  /** The generated key: From, To and a checksum, joined by U+2063. */
  key: string;
  /** Epoch seconds. */
  from: number;
  /** Epoch seconds. */
  to: number;
}

/**
 * Keeps a demo behind a time-limited key. LOCKED shows a black scrim and a key
 * modal; OPENED removes them; ADMIN (`?admin=true`) generates keys. Dispatches
 * `neodigm-demo-gate-state` and, in ADMIN, `neodigm-demo-gate-key`. For
 * salespeople demoing unreleased software on a call. `<a href>` children show
 * on the locked screen as new-tab buttons below OK, such as videos for the
 * presenter.
 */
export class NeodigmDemoGate extends HTMLElement {
  readonly state: GateState;
  /** localStorage key that remembers an accepted key. Default `n55-demo-gate`. */
  readonly storageKey: string;
  /** The key generated in ADMIN, or `''`. */
  readonly generatedKey: string;
  /** Opens the gate with `key` if it is valid now. */
  unlock(key: string): 'valid' | 'malformed' | 'early' | 'expired';
  /** Forgets the remembered key and locks. Does nothing in ADMIN. */
  lock(): void;
}

declare global {
  interface HTMLElementTagNameMap {
    'neodigm-demo-gate': NeodigmDemoGate;
  }
  interface HTMLElementEventMap {
    'neodigm-demo-gate-state': CustomEvent<DemoGateStateDetail>;
    'neodigm-demo-gate-key': CustomEvent<DemoGateKeyDetail>;
  }
}
