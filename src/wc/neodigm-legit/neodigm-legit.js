/**
 * `<neodigm-legit>` — the original's `mvvLegit`: self-serve auth flow for a
 * single-page app, with its routes built in.
 *
 * ```html
 * <neodigm-legit base="https://api.example.com"></neodigm-legit>
 * <script type="module">
 *   import '@machfivetechchicago/machvive-neodigm55-ux/legit';
 *   const legit = document.querySelector('neodigm-legit');
 *   legit.addEventListener('neodigm-legit-navigate', (e) => router.navigate(e.detail.path));
 *   router.hooks({ before: (done, match) => done(legit.isRouteAllowed(match.url)) });
 * </script>
 * ```
 *
 * It draws nothing. It decides the sign-in state, where the page should go,
 * and which routes that state may visit; the app's router does the going.
 *
 * - **Navigation is an event**, `neodigm-legit-navigate`, with `{ token, path }`
 *   (`verf_link_route`, `verf-link`). Any router can listen. It is cancelable:
 *   an app keeping a visitor where they are (an invite landing, say) calls
 *   `preventDefault()`. The original took one callback, `setNavConroller`.
 * - **State is an event too**, `neodigm-legit-state`, with `{ state, name }`,
 *   and the host's `state` attribute (`state="AUTH"`) for CSS. The original
 *   took one callback, `setOnState`.
 * - **The session is plain JSON** in `localStorage` under `storage-key`
 *   (default `mvv`): `{ state, ts, token }`. The original LZString-compressed
 *   it, which hid nothing from any script on the page.
 * - **While connected, `fetch` to `base` carries the bearer token**, plus the
 *   original's `machvive` and `x-m5t-brand` headers. A 401 or 403 while signed
 *   in signs out. The original's wrapper decided by substring, so any URL
 *   mentioning the API got the token, and threw on a `Request` or `URL`
 *   argument, breaking every fetch on the page.
 *
 * On connecting it does what `mvvLegit.init()` did, a tick later so listeners
 * added in the same script are in place: state UNKNOWN, navigate to splash,
 * restore the saved state, and after `splash-delay` ms (default 3200) navigate
 * to where that state lands.
 */
import { LEGIT_STATES, LEGIT_DEFAULTS, stateName, isState, routePath, isRouteAllowed, landingRoute, inScope } from '../../conductor/legit.js';

const NAVIGATE = 'neodigm-legit-navigate';
const STATE = 'neodigm-legit-state';
const { UNKNOWN, UNAUTH, AUTH } = LEGIT_STATES;

export class NeodigmLegit extends HTMLElement {
  #state = UNKNOWN;
  #begun = false;
  #startTimer = null;
  #landing = null;        // { target, unauth } until the splash delay ends
  #landingTimer = null;
  #fetch = null;          // the wrapper this element installed

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    if (!this.shadowRoot.firstChild) {
      this.shadowRoot.innerHTML = '<style>:host { display: none; }</style>';
    }
    this.#wrapFetch();
    if (!this.#begun) this.#startTimer = setTimeout(() => this.#start(), 0);
    else if (this.#landing) this.#scheduleLanding();
  }

  disconnectedCallback() {
    clearTimeout(this.#startTimer);
    clearTimeout(this.#landingTimer);
    this.#startTimer = this.#landingTimer = null;
    this.#unwrapFetch();
  }

  /** The state code, 0 to 5. */
  get state() { return this.#state; }

  /** The state's name: `'UNKNOWN'` … `'FORGOT'`. */
  get stateName() { return stateName(this.#state); }

  /** Signed in with `token`: state AUTH, saved, and on to home. */
  doSignin(token = null) {
    if (!token || !this.#ready()) return this;
    this.#set(AUTH, token);
    this.#navigate('home_route');
    return this;
  }

  /** Signed out: state UNAUTH, the session removed, and on to splash. */
  doSignout() {
    if (!this.#ready()) return this;
    this.#set(UNAUTH, null);
    this.#navigate('splash_route');
    return this;
  }

  /**
   * Signed up, not yet verified: on to verf_link. The state is UNAUTH, not
   * UNVERF, as in the original, so a reload lands on sign-in.
   */
  doUNVERF() {
    if (!this.#ready()) return this;
    this.#set(UNAUTH, '');
    this.#navigate('verf_link_route');
    return this;
  }

  /** Whether the current state may visit `route`, a token or a router path. */
  isRouteAllowed(route) {
    return isRouteAllowed(route, this.#state);
  }

  /** Connected, and the start-up has run (running it now if it had not). */
  #ready() {
    if (!this.isConnected) return false;
    if (!this.#begun) {
      clearTimeout(this.#startTimer);
      this.#start();
    }
    // An explicit sign-in or out outranks wherever the splash was heading.
    clearTimeout(this.#landingTimer);
    this.#landing = this.#landingTimer = null;
    return true;
  }

  #start() {
    this.#begun = true;
    this.#startTimer = null;
    if (!this.getAttribute('base')) {
      console.warn('neodigm-legit: no base attribute, so no request will carry the bearer token');
    }
    this.#changeState(UNKNOWN);
    this.#navigate('splash_route');
    const saved = this.#read();
    const win = this.ownerDocument.defaultView;
    const target = landingRoute(saved, {
      route: new URLSearchParams(win?.location.search ?? '').get('route'),
      splashToSignin: !this.hasAttribute('stay-on-splash')
    });
    if (saved?.state) this.#changeState(saved.state);
    this.#landing = { target, unauth: !saved?.state };
    this.#scheduleLanding();
  }

  #scheduleLanding() {
    const delay = Number(this.getAttribute('splash-delay') ?? LEGIT_DEFAULTS.splashDelay);
    clearTimeout(this.#landingTimer);
    this.#landingTimer = setTimeout(() => {
      const { target, unauth } = this.#landing;
      this.#landing = this.#landingTimer = null;
      if (unauth) this.#changeState(UNAUTH);
      this.#navigate(target);
    }, Number.isFinite(delay) ? delay : LEGIT_DEFAULTS.splashDelay);
  }

  #navigate(token) {
    this.dispatchEvent(new CustomEvent(NAVIGATE, {
      bubbles: true, composed: true, cancelable: true,
      detail: { token, path: routePath(token) }
    }));
  }

  #changeState(state) {
    this.#state = state;
    this.setAttribute('state', stateName(state));
    this.dispatchEvent(new CustomEvent(STATE, {
      bubbles: true, composed: true,
      detail: { state, name: stateName(state) }
    }));
  }

  /** Changes state and saves it; a `token` of null removes the session. */
  #set(state, token) {
    this.#changeState(state);
    this.#write(token === null ? null : { state, ts: new Date().toISOString(), token });
  }

  get #key() {
    return this.getAttribute('storage-key') || LEGIT_DEFAULTS.storageKey;
  }

  get #storage() {
    try { return this.ownerDocument.defaultView?.localStorage ?? null; } catch { return null; }
  }

  /** The saved session, or null for none, a broken one, or no storage. */
  #read() {
    try {
      const saved = JSON.parse(this.#storage?.getItem(this.#key) ?? 'null');
      return saved && typeof saved === 'object' && isState(saved.state) ? saved : null;
    } catch {
      return null;
    }
  }

  #write(session) {
    try {
      if (session) this.#storage?.setItem(this.#key, JSON.stringify(session));
      else this.#storage?.removeItem(this.#key);
    } catch (err) {
      console.warn(`neodigm-legit: could not save the session: ${err.message}`);
    }
  }

  #wrapFetch() {
    const win = this.ownerDocument.defaultView;
    if (this.#fetch || typeof win?.fetch !== 'function') return;
    const inner = win.fetch;
    const record = { win, inner, active: true };
    const send = (input, init) => this.#send(inner, win, input, init);
    record.wrapper = function fetch(input, init) {
      return record.active ? send(input, init) : inner.call(win, input, init);
    };
    win.fetch = record.wrapper;
    this.#fetch = record;
  }

  /** Restores `fetch` if nothing wrapped it since; otherwise steps aside. */
  #unwrapFetch() {
    const record = this.#fetch;
    if (!record) return;
    record.active = false;
    if (record.win.fetch === record.wrapper) record.win.fetch = record.inner;
    this.#fetch = null;
  }

  #send(inner, win, input, init = {}) {
    const isRequest = typeof Request === 'function' && input instanceof Request;
    const base = this.getAttribute('base');
    if (!base || !inScope(isRequest ? input.url : String(input), base, win.location?.href)) {
      return inner.call(win, input, init);
    }
    const headers = new Headers(init?.headers ?? (isRequest ? input.headers : undefined));
    const token = this.#read()?.token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    headers.set('machvive', 'Neodigm');
    const brand = this.#storage?.getItem('mvvBrand');
    if (brand) headers.set('x-m5t-brand', brand);
    return inner.call(win, input, { ...init, headers }).then((response) => {
      if ((response.status === 401 || response.status === 403) && this.#state === AUTH) this.doSignout();
      return response;
    });
  }
}

if (!customElements.get('neodigm-legit')) {
  customElements.define('neodigm-legit', NeodigmLegit);
}
