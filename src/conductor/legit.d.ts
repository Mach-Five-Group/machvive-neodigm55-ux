/** The original's state codes. */
export declare const LEGIT_STATES: Readonly<{
  UNKNOWN: 0; UNAUTH: 1; UNVERF: 2; UNKYC: 3; AUTH: 4; FORGOT: 5;
}>;

export type LegitState = 0 | 1 | 2 | 3 | 4 | 5;
export type LegitStateName = 'UNKNOWN' | 'UNAUTH' | 'UNVERF' | 'UNKYC' | 'AUTH' | 'FORGOT';

export type LegitRouteToken =
  | 'error_route' | 'forgot_route' | 'home_route' | 'resetforgot_route'
  | 'resethash_route' | 'signin_route' | 'signout_route' | 'signup_route'
  | 'splash_route' | 'verf_link_route' | 'offline_route';

export interface LegitRoute {
  readonly token: LegitRouteToken;
  readonly states: readonly LegitState[];
}

/** The eleven built-in routes and the states that may visit each. */
export declare const LEGIT_ROUTES: readonly LegitRoute[];

export declare const LEGIT_DEFAULTS: Readonly<{ storageKey: string; splashDelay: number }>;

export interface LegitSession {
  state: LegitState;
  ts: string;
  token: string;
}

export declare function stateName(code: number): LegitStateName | undefined;
export declare function isState(code: unknown): code is LegitState;
/** A token or a router path (`verf-link`, `/verf-link`, `#/verf-link`) as a token. `''` is splash. */
export declare function routeToken(route: string): string;
/** `'verf_link_route'` → `'verf-link'`. */
export declare function routePath(token: string): string;
/** Whether `state` may visit `route`. A route the table does not know is allowed; null is not. */
export declare function isRouteAllowed(route: string | null | undefined, state: number): boolean;
/** Where a page lands after the splash, from the saved session. */
export declare function landingRoute(
  saved: { state: number } | null,
  options?: { route?: string | null; splashToSignin?: boolean }
): string;
/** Whether a request to `url` goes to the API at `base`: same origin, under its path. */
export declare function inScope(url: string, base: string, from?: string): boolean;
