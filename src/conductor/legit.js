/**
 * The rules behind `<neodigm-legit>`: the original's `mvvLegit` states, its
 * eleven routes, and which state may visit which. Pure data and functions, so a
 * server, a test or a build step can check a route against the same table the
 * page uses, with no DOM.
 *
 * The routes are built in on purpose. Every SaaS app gets the same self-serve
 * flow (splash, sign up, verify, sign in, forgot, home) without redesigning it,
 * and maps each route token to its own router's path.
 *
 * What changed:
 *
 * - **The table is plain data.** The original shipped it LZString-compressed
 *   inside the bundle.
 * - **A route is a token or a path.** `verf_link_route`, `verf-link`,
 *   `/verf-link` and `#/verf-link` name the same route, by the rule the client
 *   apps already used to map tokens to Navigo paths.
 * - **Whether a request gets the token is decided by origin.** The original
 *   matched `BASE` as a substring of the URL, so a URL that merely mentioned the
 *   API in its query string received the bearer token.
 */

/** The original's state codes, unchanged. */
export const LEGIT_STATES = Object.freeze({
  UNKNOWN: 0,
  UNAUTH: 1,
  UNVERF: 2,
  UNKYC: 3,
  AUTH: 4,
  FORGOT: 5
});

const { UNKNOWN, UNAUTH, UNVERF, UNKYC, AUTH, FORGOT } = LEGIT_STATES;
const ALWAYS = [UNKNOWN, UNAUTH, UNVERF, UNKYC, AUTH, FORGOT];

/** The original's route table, decoded from `neodigm55__v5_0.js`. */
export const LEGIT_ROUTES = Object.freeze([
  { token: 'error_route', states: ALWAYS },
  { token: 'forgot_route', states: [UNAUTH] },
  { token: 'home_route', states: [AUTH] },
  { token: 'resetforgot_route', states: [FORGOT] },
  { token: 'resethash_route', states: [AUTH] },
  { token: 'signin_route', states: [UNAUTH, UNVERF, FORGOT] },
  { token: 'signout_route', states: [AUTH] },
  { token: 'signup_route', states: [UNAUTH] },
  { token: 'splash_route', states: ALWAYS },
  { token: 'verf_link_route', states: [UNAUTH, UNVERF, UNKYC] },
  { token: 'offline_route', states: ALWAYS }
].map(({ token, states }) => Object.freeze({ token, states: Object.freeze([...states]) })));

export const LEGIT_DEFAULTS = Object.freeze({
  storageKey: 'mvv',
  splashDelay: 3200
});

const NAMES = Object.freeze(Object.fromEntries(Object.entries(LEGIT_STATES).map(([name, code]) => [code, name])));

/** `4` → `'AUTH'`; anything else → `undefined`. */
export function stateName(code) {
  return NAMES[code];
}

/** True for one of the six state codes. */
export function isState(code) {
  return Number.isInteger(code) && Object.hasOwn(NAMES, code);
}

/**
 * The route token for a token or a router path. `''` and `'/'` are the root,
 * which is splash. A path the table does not know becomes a token it does not
 * know, and is allowed.
 *
 * @param {string} route
 * @returns {string}
 */
export function routeToken(route) {
  const path = String(route).replace(/^[#/]+/, '').split(/[?#]/)[0];
  if (!path) return 'splash_route';
  return path.endsWith('_route') ? path : `${path.replace(/-/g, '_')}_route`;
}

/** `'verf_link_route'` → `'verf-link'`: the path a router uses for a token. */
export function routePath(token) {
  return String(token).replace(/_route$/, '').replace(/_/g, '-');
}

/**
 * Whether `state` may visit `route`. A route the table does not know is
 * allowed, as in the original: the table guards the auth flow, not the app.
 * The browser only decides what to show; the server must still refuse.
 *
 * @param {string} route a token or a path
 * @param {number} state
 */
export function isRouteAllowed(route, state) {
  if (route == null) return false;
  const token = routeToken(route);
  const known = LEGIT_ROUTES.find((r) => r.token === token);
  return known ? known.states.includes(state) : true;
}

/**
 * Where a page lands after the splash, from the saved session: the original's
 * reload routing.
 *
 * @param {{ state: number } | null} saved
 * @param {{ route?: string | null, splashToSignin?: boolean }} [options]
 *   `route` is the page's `?route=` override; `splashToSignin: false` keeps a
 *   visitor with no session on splash.
 * @returns {string} a route token
 */
export function landingRoute(saved, { route = null, splashToSignin = true } = {}) {
  let target = route ? routeToken(route) : 'signin_route';
  if (saved?.state) {
    if (saved.state === UNVERF || saved.state === UNKYC) target = 'resethash_route';
    else if (saved.state === AUTH) target = 'home_route';
    else if (saved.state === FORGOT) target = 'resetforgot_route';
  } else if (!splashToSignin) {
    target = 'splash_route';
  }
  return target;
}

/**
 * Whether a request to `url` goes to the API at `base`: same origin, and under
 * `base`'s path when it has one.
 *
 * @param {string} url absolute, or relative to `from`
 * @param {string} base
 * @param {string} [from] the page's address, for a relative `url`
 */
export function inScope(url, base, from = undefined) {
  let target, scope;
  try {
    scope = new URL(base);
    target = new URL(url, from);
  } catch {
    return false;
  }
  if (target.origin !== scope.origin) return false;
  const prefix = scope.pathname.replace(/\/+$/, '');
  return !prefix || target.pathname === prefix || target.pathname.startsWith(`${prefix}/`);
}
