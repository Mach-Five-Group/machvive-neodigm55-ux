import type { LegitState, LegitStateName } from '../../conductor/legit.js';

export interface LegitNavigateDetail {
  /** The route token, such as `verf_link_route`. */
  token: string;
  /** The router path for it, such as `verf-link`. */
  path: string;
}

export interface LegitStateDetail {
  state: LegitState;
  name: LegitStateName;
}

/**
 * The original's `mvvLegit`: self-serve auth flow with eleven built-in routes.
 * Draws nothing. Dispatches `neodigm-legit-navigate` (cancelable) and
 * `neodigm-legit-state`; while connected, `fetch` to `base` carries the
 * bearer token.
 */
export class NeodigmLegit extends HTMLElement {
  /** The state code, 0 to 5. */
  readonly state: LegitState;
  readonly stateName: LegitStateName;
  doSignin(token: string): this;
  doSignout(): this;
  /** On to verf_link. Sets UNAUTH, not UNVERF, so a reload lands on sign-in. */
  doUNVERF(): this;
  /** Whether the current state may visit `route`, a token or a router path. */
  isRouteAllowed(route: string | null | undefined): boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    'neodigm-legit': NeodigmLegit;
  }
  interface HTMLElementEventMap {
    'neodigm-legit-navigate': CustomEvent<LegitNavigateDetail>;
    'neodigm-legit-state': CustomEvent<LegitStateDetail>;
  }
}
