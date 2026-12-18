import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGIT_STATES, LEGIT_ROUTES, stateName, isState, routeToken, routePath,
  isRouteAllowed, landingRoute, inScope
} from '../src/conductor/legit.js';

const { UNKNOWN, UNAUTH, UNVERF, UNKYC, AUTH, FORGOT } = LEGIT_STATES;

describe('the legit rules', () => {
  test('the original\'s eleven routes, frozen', () => {
    // Decoded from neodigm55__v5_0.js. Every app relies on this exact table.
    assert.deepEqual(LEGIT_ROUTES.map((r) => [r.token, [...r.states]]), [
      ['error_route', [0, 1, 2, 3, 4, 5]],
      ['forgot_route', [1]],
      ['home_route', [4]],
      ['resetforgot_route', [5]],
      ['resethash_route', [4]],
      ['signin_route', [1, 2, 5]],
      ['signout_route', [4]],
      ['signup_route', [1]],
      ['splash_route', [0, 1, 2, 3, 4, 5]],
      ['verf_link_route', [1, 2, 3]],
      ['offline_route', [0, 1, 2, 3, 4, 5]]
    ]);
    assert.ok(Object.isFrozen(LEGIT_ROUTES) && LEGIT_ROUTES.every((r) => Object.isFrozen(r) && Object.isFrozen(r.states)));
    assert.ok(Object.isFrozen(LEGIT_STATES));
  });

  test('state codes and names', () => {
    assert.deepEqual([UNKNOWN, UNAUTH, UNVERF, UNKYC, AUTH, FORGOT], [0, 1, 2, 3, 4, 5]);
    assert.equal(stateName(4), 'AUTH');
    assert.equal(stateName(0), 'UNKNOWN');
    assert.equal(stateName(9), undefined);
    assert.equal(isState(0), true);
    assert.equal(isState(5), true);
    assert.equal(isState(6), false);
    assert.equal(isState('4'), false);
  });

  test('a route is a token or any spelling of its router path', () => {
    for (const route of ['verf_link_route', 'verf-link', '/verf-link', '#/verf-link', 'verf-link?uid=1']) {
      assert.equal(routeToken(route), 'verf_link_route', route);
    }
    assert.equal(routeToken(''), 'splash_route');
    assert.equal(routeToken('/'), 'splash_route');
    assert.equal(routePath('verf_link_route'), 'verf-link');
    assert.equal(routePath('home_route'), 'home');
  });

  test('each state may visit exactly its routes', () => {
    assert.equal(isRouteAllowed('home', AUTH), true);
    assert.equal(isRouteAllowed('home', UNAUTH), false);
    assert.equal(isRouteAllowed('signin', AUTH), false);
    assert.equal(isRouteAllowed('signin', FORGOT), true);
    assert.equal(isRouteAllowed('verf-link', UNKYC), true);
    assert.equal(isRouteAllowed('splash', UNKNOWN), true);
    assert.equal(isRouteAllowed('', UNKNOWN), true, 'the root is splash');
    for (const { token, states } of LEGIT_ROUTES) {
      for (const s of [0, 1, 2, 3, 4, 5]) assert.equal(isRouteAllowed(token, s), states.includes(s), `${token} in ${s}`);
    }
  });

  test('a route the table does not know is allowed; no route is not', () => {
    assert.equal(isRouteAllowed('analytics/conversions', UNAUTH), true);
    assert.equal(isRouteAllowed(null, AUTH), false);
    assert.equal(isRouteAllowed(undefined, AUTH), false);
  });

  test('the landing after the splash follows the saved state', () => {
    assert.equal(landingRoute(null), 'signin_route');
    assert.equal(landingRoute({ state: UNAUTH }), 'signin_route');
    assert.equal(landingRoute({ state: UNVERF }), 'resethash_route');
    assert.equal(landingRoute({ state: UNKYC }), 'resethash_route');
    assert.equal(landingRoute({ state: AUTH }), 'home_route');
    assert.equal(landingRoute({ state: FORGOT }), 'resetforgot_route');
  });

  test('?route= overrides the landing only where the original let it', () => {
    assert.equal(landingRoute(null, { route: 'signup' }), 'signup_route');
    assert.equal(landingRoute({ state: UNAUTH }, { route: 'forgot' }), 'forgot_route');
    assert.equal(landingRoute({ state: AUTH }, { route: 'signup' }), 'home_route');
    assert.equal(landingRoute(null, { route: 'signup', splashToSignin: false }), 'splash_route');
    assert.equal(landingRoute(null, { splashToSignin: false }), 'splash_route');
    assert.equal(landingRoute({ state: UNAUTH }, { splashToSignin: false }), 'signin_route', 'only a visitor with no session stays');
  });

  test('a request is in scope by origin, never by substring', () => {
    const base = 'https://api.example.com';
    assert.equal(inScope('https://api.example.com/m5t/v5/me', base), true);
    assert.equal(inScope('https://API.EXAMPLE.COM/x', base), true, 'hosts compare case-insensitively');
    assert.equal(inScope('https://evil.example/?x=https://api.example.com', base), false);
    assert.equal(inScope('https://api.example.com.evil.example/x', base), false);
    assert.equal(inScope('http://api.example.com/x', base), false, 'another scheme is another origin');
    assert.equal(inScope('/m5t/v5/me', base, 'https://api.example.com/app/'), true, 'relative to the page');
    assert.equal(inScope('/m5t/v5/me', base, 'https://app.example.com/'), false);
    assert.equal(inScope('not a url', base), false);
    assert.equal(inScope('https://api.example.com/x', 'not a url'), false);
  });

  test('a base with a path scopes to that path', () => {
    const base = 'https://example.com/api/';
    assert.equal(inScope('https://example.com/api', base), true);
    assert.equal(inScope('https://example.com/api/me', base), true);
    assert.equal(inScope('https://example.com/apiary', base), false);
    assert.equal(inScope('https://example.com/other', base), false);
  });
});
