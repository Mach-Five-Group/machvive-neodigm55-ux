import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../src/wc/neodigm-legit/neodigm-legit.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/**
 * Waits until the log holds `goes` navigations: the splash, then the landing.
 * Polled rather than slept, because a fixed wait for a 5ms splash timer
 * failed under a loaded parallel run.
 */
async function landed(log, goes = 2) {
  const until = Date.now() + 2000;
  while (log.filter((l) => l.startsWith('go ')).length < goes && Date.now() < until) await tick(5);
}
const BASE = 'https://api.example.com';
const storage = () => window.localStorage;

/** Records every navigate and state event, in order. */
function record(el) {
  const log = [];
  el.addEventListener('neodigm-legit-navigate', (e) => log.push(`go ${e.detail.token} ${e.detail.path}`));
  el.addEventListener('neodigm-legit-state', (e) => log.push(`state ${e.detail.state} ${e.detail.name}`));
  return log;
}

/** A legit with listeners attached before its start-up tick, as a page's script would. */
function mount(attrs = `base="${BASE}" splash-delay="5"`) {
  document.body.innerHTML = `<neodigm-legit ${attrs}></neodigm-legit>`;
  const el = document.querySelector('neodigm-legit');
  return { el, log: record(el) };
}

/** Captures console.warn for the length of a test. */
function warnings() {
  const said = [];
  const warn = console.warn;
  console.warn = (m) => said.push(String(m));
  return { said, restore: () => { console.warn = warn; } };
}

/** A fetch stub on the page that records what it was sent. */
function stubFetch(status = 200) {
  const sent = [];
  window.fetch = function (input, init) {
    sent.push({ input, init, self: this });
    return Promise.resolve({ status });
  };
  return { sent, original: window.fetch };
}

const save = (session) => storage().setItem('mvv', JSON.stringify(session));
const saved = (key = 'mvv') => JSON.parse(storage().getItem(key));

let quiet;
beforeEach(() => { storage().clear(); quiet = warnings(); });
afterEach(() => {
  document.body.replaceChildren();
  delete window.fetch;
  window.history.replaceState(null, '', '/');
  quiet.restore();
});

describe('<neodigm-legit>', () => {
  test('draws nothing', () => {
    const { el } = mount();
    assert.match(el.shadowRoot.innerHTML, /:host \{ display: none; \}/);
    assert.equal(el.shadowRoot.children.length, 1);
  });

  test('a visitor with no session: splash, then UNAUTH and sign-in after the delay', async () => {
    const { el, log } = mount();
    assert.deepEqual(log, [], 'waits a tick, so listeners added after the import are in place');
    await tick();
    assert.deepEqual(log, ['state 0 UNKNOWN', 'go splash_route splash']);
    assert.equal(el.getAttribute('state'), 'UNKNOWN');
    await landed(log);
    assert.deepEqual(log.slice(2), ['state 1 UNAUTH', 'go signin_route signin']);
    assert.equal(el.state, 1);
    assert.equal(el.stateName, 'UNAUTH');
    assert.equal(el.getAttribute('state'), 'UNAUTH');
  });

  test('a saved session restores its state at once and lands where it belongs', async () => {
    save({ state: 4, ts: 'x', token: 'jwt' });
    const { el, log } = mount();
    await tick();
    assert.deepEqual(log, ['state 0 UNKNOWN', 'go splash_route splash', 'state 4 AUTH']);
    await landed(log);
    assert.deepEqual(log.slice(3), ['go home_route home']);
    assert.equal(el.state, 4);
  });

  test('splash-delay is honoured', async () => {
    const { log } = mount(`base="${BASE}" splash-delay="60"`);
    await tick(30);
    assert.equal(log.length, 2, 'still on splash');
    await landed(log);
    assert.equal(log.at(-1), 'go signin_route signin');
  });

  test('stay-on-splash keeps a visitor with no session on splash', async () => {
    const { log } = mount(`base="${BASE}" splash-delay="1" stay-on-splash`);
    await landed(log);
    assert.equal(log.at(-1), 'go splash_route splash');
    assert.equal(log.at(-2), 'state 1 UNAUTH');
  });

  test('?route= picks the landing', async () => {
    window.history.replaceState(null, '', '/?route=signup');
    const { log } = mount();
    await landed(log);
    assert.equal(log.at(-1), 'go signup_route signup');
  });

  test('a broken saved session counts as none', async () => {
    storage().setItem('mvv', 'ᭃ㰱 not json');
    const { log } = mount();
    await landed(log);
    assert.equal(log.at(-1), 'go signin_route signin');
    save({ state: 9, token: 'x' });
    const second = mount();
    await landed(second.log);
    assert.equal(second.log.at(-1), 'go signin_route signin', 'an unknown state too');
    assert.equal(second.el.state, 1, 'and it is UNAUTH, not the unknown code');
    assert.ok(!second.log.some((l) => l.startsWith('state 9')));
  });

  test('doSignin: AUTH, the session saved as plain JSON, and home', async () => {
    const { el, log } = mount();
    await tick();
    log.length = 0;
    assert.equal(el.doSignin('jwt-1'), el, 'chains');
    assert.deepEqual(log, ['state 4 AUTH', 'go home_route home']);
    const s = saved();
    assert.equal(s.state, 4);
    assert.equal(s.token, 'jwt-1');
    assert.ok(!Number.isNaN(Date.parse(s.ts)));
  });

  test('doSignin without a token does nothing', async () => {
    const { el, log } = mount();
    await tick();
    log.length = 0;
    el.doSignin();
    el.doSignin('');
    assert.deepEqual(log, []);
    assert.equal(storage().getItem('mvv'), null);
  });

  test('doSignout: UNAUTH, the session removed, and splash', async () => {
    save({ state: 4, ts: 'x', token: 'jwt' });
    const { el, log } = mount();
    await tick();
    log.length = 0;
    el.doSignout();
    assert.deepEqual(log, ['state 1 UNAUTH', 'go splash_route splash']);
    assert.equal(storage().getItem('mvv'), null);
  });

  test('doUNVERF sets UNAUTH, not UNVERF, with an empty token, and goes to verf_link', async () => {
    const { el, log } = mount();
    await tick();
    log.length = 0;
    el.doUNVERF();
    assert.deepEqual(log, ['state 1 UNAUTH', 'go verf_link_route verf-link']);
    assert.deepEqual({ ...saved(), ts: 0 }, { state: 1, token: '', ts: 0 });
  });

  test('a sign-in during the splash is not overridden when the splash ends', async () => {
    const { el, log } = mount(`base="${BASE}" splash-delay="15"`);
    await tick();
    el.doSignin('jwt');
    await tick(40);
    assert.equal(el.state, 4);
    assert.equal(log.at(-1), 'go home_route home');
    assert.ok(!log.includes('go signin_route signin'));
  });

  test('a sign-in during the splash stays cancelled when the element is moved', async () => {
    const { el, log } = mount(`base="${BASE}" splash-delay="10"`);
    await tick();
    el.doSignin('jwt');
    el.remove();
    document.body.append(el);
    await tick(30);
    assert.equal(el.state, 4);
    assert.equal(log.at(-1), 'go home_route home');
  });

  test('a method called before the start-up tick runs the start-up first', () => {
    const { el, log } = mount();
    el.doSignin('jwt');
    assert.deepEqual(log, ['state 0 UNKNOWN', 'go splash_route splash', 'state 4 AUTH', 'go home_route home']);
  });

  test('methods do nothing while disconnected', () => {
    const el = document.createElement('neodigm-legit');
    const log = record(el);
    el.doSignin('jwt');
    el.doSignout();
    el.doUNVERF();
    assert.deepEqual(log, []);
    assert.equal(storage().getItem('mvv'), null);
  });

  test('isRouteAllowed checks the current state against the built-in table', async () => {
    const { el, log } = mount();
    assert.equal(el.isRouteAllowed('splash'), true, 'UNKNOWN before the start-up');
    assert.equal(el.isRouteAllowed('signin'), false);
    await landed(log);
    assert.equal(el.isRouteAllowed('signin'), true);
    assert.equal(el.isRouteAllowed('#/home'), false);
    el.doSignin('jwt');
    assert.equal(el.isRouteAllowed('home'), true);
    assert.equal(el.isRouteAllowed('signup_route'), false);
    assert.equal(el.isRouteAllowed('analytics/conversions'), true);
    assert.equal(el.isRouteAllowed(null), false);
  });

  test('navigation is cancelable, events bubble, and cancelling leaves the state', async () => {
    const { el } = mount();
    await tick();
    let seen = null;
    document.body.addEventListener('neodigm-legit-navigate', (e) => { seen = e; e.preventDefault(); }, { once: true });
    el.doSignin('jwt');
    assert.equal(seen.cancelable, true);
    assert.equal(seen.defaultPrevented, true);
    assert.equal(seen.composed, true);
    assert.equal(el.state, 4);
  });

  test('storage-key names the saved session', async () => {
    const { el } = mount(`base="${BASE}" splash-delay="1" storage-key="app2"`);
    await tick();
    el.doSignin('jwt');
    assert.equal(saved('app2').token, 'jwt');
    assert.equal(storage().getItem('mvv'), null);
  });

  test('a missing base warns once it starts', async () => {
    mount('splash-delay="1"');
    await tick();
    assert.match(quiet.said.join('\n'), /neodigm-legit: no base attribute/);
  });

  test('stops its splash timer when removed', async () => {
    const { el, log } = mount(`base="${BASE}" splash-delay="10"`);
    await tick();
    el.remove();
    await tick(30);
    assert.equal(log.length, 2, 'never landed');
    document.body.append(el);
    await landed(log);
    assert.deepEqual(log.slice(2), ['state 1 UNAUTH', 'go signin_route signin'], 'reconnecting finishes the landing, without a second splash');
  });
});

describe('<neodigm-legit> and fetch', () => {
  test('a request to base carries the token and the original\'s headers', async () => {
    const { sent } = stubFetch();
    save({ state: 4, ts: 'x', token: 'jwt' });
    storage().setItem('mvvBrand', 'acme');
    mount();
    await window.fetch(`${BASE}/m5t/v5/me`, { headers: { 'X-Own': '1' } });
    const h = sent[0].init.headers;
    assert.equal(h.get('Authorization'), 'Bearer jwt');
    assert.equal(h.get('machvive'), 'Neodigm');
    assert.equal(h.get('x-m5t-brand'), 'acme');
    assert.equal(h.get('X-Own'), '1', 'the page\'s own headers are kept');
    assert.equal(sent[0].self, window, 'called on the window, as fetch requires');
  });

  test('the token is read at request time, so a sign-in applies to the next request', async () => {
    const { sent } = stubFetch();
    const { el } = mount();
    await tick();
    await window.fetch(`${BASE}/a`);
    el.doSignin('fresh');
    await window.fetch(`${BASE}/b`);
    assert.equal(sent[0].init.headers.get('Authorization'), null);
    assert.equal(sent[1].init.headers.get('Authorization'), 'Bearer fresh');
  });

  test('a URL that only mentions base gets nothing', async () => {
    const { sent } = stubFetch();
    save({ state: 4, ts: 'x', token: 'jwt' });
    mount();
    const init = { headers: { a: '1' } };
    await window.fetch(`https://evil.example/?next=${BASE}/me`, init);
    assert.equal(sent[0].init, init, 'passed through untouched');
  });

  test('a Request or URL argument works', async () => {
    const { sent } = stubFetch();
    save({ state: 4, ts: 'x', token: 'jwt' });
    mount();
    await window.fetch(new Request(`${BASE}/r`, { headers: { 'X-Req': 'yes' } }));
    await window.fetch(new URL(`${BASE}/u`));
    assert.equal(sent[0].init.headers.get('Authorization'), 'Bearer jwt');
    assert.equal(sent[0].init.headers.get('X-Req'), 'yes', 'the Request\'s own headers are kept');
    assert.equal(sent[1].init.headers.get('Authorization'), 'Bearer jwt');
  });

  test('a 401 or 403 while signed in signs out; otherwise it does not', async () => {
    save({ state: 4, ts: 'x', token: 'jwt' });
    stubFetch(401);
    const { el, log } = mount();
    await tick();
    await window.fetch(`${BASE}/a`);
    assert.equal(el.state, 1);
    assert.equal(log.at(-1), 'go splash_route splash');
    assert.equal(storage().getItem('mvv'), null);

    log.length = 0;
    await window.fetch(`${BASE}/a`);
    assert.deepEqual(log, [], 'not signed in: nothing to sign out of');

    el.doSignin('jwt');
    stubFetch(403);
    el.remove();
    document.body.append(el);
    await window.fetch(`${BASE}/a`);
    assert.equal(el.state, 1, '403 too');

    el.doSignin('jwt');
    await window.fetch('https://other.example/a');
    assert.equal(el.state, 4, 'only responses from base count');
  });

  test('removing it restores fetch; one wrapped since is left in place and passed through', async () => {
    const { sent, original } = stubFetch();
    const { el } = mount();
    assert.notEqual(window.fetch, original);
    el.remove();
    assert.equal(window.fetch, original);

    document.body.append(el);
    const later = window.fetch;
    const outer = (...a) => later(...a);
    window.fetch = outer;
    el.remove();
    assert.equal(window.fetch, outer, 'not unwrapped from under someone else');
    save({ state: 4, ts: 'x', token: 'jwt' });
    await window.fetch(`${BASE}/a`);
    assert.equal(sent.at(-1).init, undefined, 'and it no longer adds the token');
  });
});
