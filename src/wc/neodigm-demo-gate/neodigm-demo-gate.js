/**
 * `<neodigm-demo-gate>` — keeps a demo behind a time-limited key.
 *
 * ```html
 * <neodigm-demo-gate data-n55-theme="brand"></neodigm-demo-gate>
 * ```
 *
 * Three states, reflected as `state` on the host:
 *
 * - **LOCKED**, the default: a black scrim over the whole viewport, and a
 *   modal asking for a key. A key valid right now opens the gate. The context
 *   menu is disabled while locked.
 * - **OPENED**: the scrim and modal are gone. The key is remembered, so a
 *   reload stays open, until the key's To time, when the gate locks again.
 * - **ADMIN**, when the query string has `admin=true`: the same scrim, with a
 *   modal of two date-time pickers, From and To, that generates a key.
 *
 * A key is two epoch timestamps and a checksum, joined by an invisible
 * separator; the rules are headless in the conductor (`makeGateKey`,
 * `checkGateKey`). **This is a gate for a demo, not access control**: the
 * page is in the browser behind the scrim, and anyone who reads this file can
 * mint a key.
 *
 * The host's `data-n55-theme` colours the OK buttons.
 */
import { THEMES, THEME_ATTR, paletteReaches } from '../../conductor/theme.js';
import { shake } from '../../conductor/effects.js';
import { GATE_STATES, makeGateKey, readGateKey, checkGateKey } from '../../conductor/gate.js';

const { LOCKED, OPENED, ADMIN } = GATE_STATES;
const DEFAULT_KEY = 'n55-demo-gate';
/** setTimeout's ceiling; a longer wait re-arms when it fires. */
const MAX_DELAY = 2 ** 31 - 1;

const STYLES = `
  :host {
    position: fixed;
    inset: 0;
    z-index: 2147483000;
    display: block;
    background: black;
  }
  :host([state="OPENED"]), :host([hidden]) { display: none; }

  dialog {
    box-sizing: border-box;
    inline-size: min(92vw, 26rem);
    padding: 24px;
    border: 1px solid var(--n55-line, rgb(0 0 0 / .12));
    border-radius: 8px;
    background: var(--n55-surface, #fff);
    color: var(--n55-surface-ink, #1a1a1a);
    font: inherit;
  }
  dialog::backdrop { background: black; }
  /* Without showModal, the dialog sits centred over the host's scrim. */
  dialog[open]:not(:modal) { position: fixed; inset: 0; margin: auto; block-size: fit-content; }

  h2 { margin: 0 0 16px; font-size: 1.25rem; }
  form { display: grid; gap: 12px; }
  form[hidden] { display: none; }
  label { display: grid; gap: 4px; font-size: .875rem; }
  input {
    box-sizing: border-box;
    inline-size: 100%;
    padding: 8px 10px;
    border: 1px solid var(--n55-line, rgb(0 0 0 / .12));
    border-radius: 6px;
    background: var(--n55-surface, #fff);
    color: inherit;
    font: inherit;
  }
  .row { display: flex; gap: 8px; }
  .row input { flex: 1; }
  button {
    padding: 8px 18px;
    border: 0;
    border-radius: 6px;
    background: var(--n55-inverse, #1a1a1a);
    color: var(--n55-inverse-ink, #fff);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  ${Object.keys(THEMES).map((name) => `
  :host([${THEME_ATTR}="${name}"]) button {
    background: var(--n55-${name}-legible);
    color: var(--n55-${name}-legible-ink);
  }`).join('')}
  .message { min-block-size: 1.25em; margin: 0; font-size: .875rem; }
  .message:empty { min-block-size: 0; }
  .result[hidden] { display: none; }
`;

const MARKUP = `
  <style>${STYLES}</style>
  <dialog part="modal" aria-labelledby="title">
    <h2 id="title"></h2>
    <form class="lock" part="lock" hidden>
      <label>Key
        <input name="key" part="input" autocomplete="off" spellcheck="false" autocapitalize="off" required>
      </label>
      <button part="ok">OK</button>
    </form>
    <form class="admin" part="admin" hidden>
      <label>From <input name="from" type="datetime-local" part="input" required></label>
      <label>To <input name="to" type="datetime-local" part="input" required></label>
      <button part="ok">OK</button>
      <div class="result" part="result" hidden>
        <label>Key
          <span class="row">
            <input name="generated" part="input" readonly>
            <button type="button" class="copy" part="copy">Copy</button>
          </span>
        </label>
      </div>
    </form>
    <p class="message" part="message" role="alert"></p>
  </dialog>
`;

/** A date for a message, in the visitor's locale. */
const when = (s) => new Date(s * 1000).toLocaleString();

export class NeodigmDemoGate extends HTMLElement {
  #relock = null;
  #generated = '';
  #onContextMenu = (ev) => { if (this.state === LOCKED) ev.preventDefault(); };

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    if (!this.shadowRoot.firstChild) {
      this.shadowRoot.innerHTML = MARKUP;
      const root = this.shadowRoot;
      root.querySelector('.lock').addEventListener('submit', (ev) => { ev.preventDefault(); this.#submitKey(); });
      root.querySelector('.admin').addEventListener('submit', (ev) => { ev.preventDefault(); this.#submitAdmin(); });
      root.querySelector('.copy').addEventListener('click', () => this.#copy());
      const dialog = root.querySelector('dialog');
      // Escape must not dismiss the gate. Chrome lets a second Escape close a
      // modal dialog even when cancel is prevented, so a close reopens it.
      dialog.addEventListener('cancel', (ev) => ev.preventDefault());
      dialog.addEventListener('close', () => { if (this.state !== OPENED && this.isConnected) this.#showDialog(); });
    }
    this.ownerDocument.addEventListener('contextmenu', this.#onContextMenu, true);
    this.#enter(this.#initialState(), false);
  }

  disconnectedCallback() {
    this.ownerDocument.removeEventListener('contextmenu', this.#onContextMenu, true);
    clearTimeout(this.#relock);
    this.#relock = null;
  }

  /** `'LOCKED'`, `'OPENED'` or `'ADMIN'`. */
  get state() {
    const s = this.getAttribute('state');
    return s === OPENED || s === ADMIN ? s : LOCKED;
  }

  /** Where the key is remembered in localStorage. Default `n55-demo-gate`. */
  get storageKey() { return this.getAttribute('storage-key') || DEFAULT_KEY; }

  /** The key generated in ADMIN, or `''` before one is. */
  get generatedKey() { return this.#generated; }

  /**
   * Opens the gate with `key` if it is valid now.
   * @returns {'valid' | 'malformed' | 'early' | 'expired'}
   */
  unlock(key) {
    const result = checkGateKey(key);
    if (result === 'valid' && this.state === LOCKED) {
      this.#store(key.trim());
      this.#enter(OPENED);
    }
    return result;
  }

  /** Forgets the remembered key and locks. Does nothing in ADMIN. */
  lock() {
    this.#store(null);
    if (this.state === OPENED) this.#enter(LOCKED);
  }

  #initialState() {
    const params = new URLSearchParams(this.ownerDocument.defaultView?.location.search ?? '');
    if (params.get('admin') === 'true') return ADMIN;
    const saved = this.#stored();
    if (saved && checkGateKey(saved) === 'valid') return OPENED;
    if (saved) this.#store(null);
    return LOCKED;
  }

  #enter(state, announce = true) {
    this.setAttribute('state', state);
    const root = this.shadowRoot;
    const dialog = root.querySelector('dialog');
    root.querySelector('.message').textContent = '';
    clearTimeout(this.#relock);
    this.#relock = null;

    if (state === OPENED) {
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
      this.#armRelock();
    } else {
      root.querySelector('#title').textContent = state === ADMIN ? 'Generate a demo key' : 'Enter your demo key';
      root.querySelector('.lock').hidden = state !== LOCKED;
      root.querySelector('.admin').hidden = state !== ADMIN;
      this.#showDialog();
      // A tick later: a gate shows as it connects, which can be before the
      // page's installTheme() has run.
      setTimeout(() => { if (this.isConnected && this.state !== OPENED) paletteReaches(this); });
    }
    if (announce) {
      this.dispatchEvent(new CustomEvent('neodigm-demo-gate-state', {
        bubbles: true, composed: true, detail: { state }
      }));
    }
  }

  #showDialog() {
    const dialog = this.shadowRoot.querySelector('dialog');
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') {
      try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); }
    } else {
      dialog.setAttribute('open', '');
    }
    const field = this.shadowRoot.querySelector(this.state === ADMIN ? '[name="from"]' : '[name="key"]');
    field?.focus({ preventScroll: true });
  }

  /** Locks again when the remembered key's To time passes. */
  #armRelock() {
    const span = readGateKey(this.#stored() ?? '');
    if (!span) return;
    const wait = span.to * 1000 - Date.now();
    this.#relock = setTimeout(() => {
      this.#relock = null;
      if (this.state !== OPENED) return;
      if (checkGateKey(this.#stored() ?? '') === 'valid') this.#armRelock();
      else this.lock();
    }, Math.max(0, Math.min(wait, MAX_DELAY)));
  }

  #submitKey() {
    const input = this.shadowRoot.querySelector('[name="key"]');
    const key = input.value;
    const result = this.unlock(key);
    if (result === 'valid') { input.value = ''; return; }
    const span = readGateKey(key);
    this.#reject(
      result === 'early' ? `That key opens on ${when(span.from)}.`
        : result === 'expired' ? `That key expired on ${when(span.to)}.`
          : 'That key is not valid.'
    );
  }

  #submitAdmin() {
    const form = this.shadowRoot.querySelector('.admin');
    // datetime-local is the visitor's local time, which new Date() reads it as.
    const from = new Date(form.elements.from.value);
    const to = new Date(form.elements.to.value);
    if (!form.elements.from.value || !form.elements.to.value || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      this.#reject('Choose a From and a To date and time.');
      return;
    }
    if (to <= from) {
      this.#reject('To must be later than From.');
      return;
    }
    const key = makeGateKey(from, to);
    this.#generated = key;
    form.elements.generated.value = key;
    form.querySelector('.result').hidden = false;
    const span = readGateKey(key);
    this.shadowRoot.querySelector('.message').textContent =
      `Opens ${when(span.from)}, expires ${when(span.to)}.`;
    this.dispatchEvent(new CustomEvent('neodigm-demo-gate-key', {
      bubbles: true, composed: true, detail: { key, ...span }
    }));
  }

  async #copy() {
    const message = this.shadowRoot.querySelector('.message');
    try {
      await this.ownerDocument.defaultView.navigator.clipboard.writeText(this.#generated);
      message.textContent = 'Key copied.';
    } catch {
      this.shadowRoot.querySelector('[name="generated"]').select();
      message.textContent = 'Copy the selected key.';
    }
  }

  #reject(text) {
    this.shadowRoot.querySelector('.message').textContent = text;
    shake(this.shadowRoot.querySelector('dialog'));
  }

  #stored() {
    try { return this.ownerDocument.defaultView.localStorage.getItem(this.storageKey); } catch { return null; }
  }

  #store(key) {
    try {
      const storage = this.ownerDocument.defaultView.localStorage;
      if (key) storage.setItem(this.storageKey, key);
      else storage.removeItem(this.storageKey);
    } catch { /* storage refused: the gate still opens, for this page view */ }
  }
}

if (!customElements.get('neodigm-demo-gate')) {
  customElements.define('neodigm-demo-gate', NeodigmDemoGate);
}
