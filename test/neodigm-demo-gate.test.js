import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../src/wc/neodigm-demo-gate/neodigm-demo-gate.js';
import { makeGateKey, readGateKey, checkGateKey, GATE_SEPARATOR } from '../src/conductor/gate.js';
import { THEME_NAMES, installTheme, resetPaletteWarning } from '../src/conductor/theme.js';

const HOUR = 3600e3;
const live = () => makeGateKey(Date.now() - HOUR, Date.now() + HOUR);
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function mount(attrs = '') {
  document.body.innerHTML = `<p>demo</p><neodigm-demo-gate ${attrs}></neodigm-demo-gate>`;
  const el = document.querySelector('neodigm-demo-gate');
  const log = [];
  el.addEventListener('neodigm-demo-gate-state', (e) => log.push(e.detail.state));
  return { el, log, $: (q) => el.shadowRoot.querySelector(q) };
}
const submit = (form) => form.dispatchEvent(new window.Event('submit', { cancelable: true }));
const rightClick = () => document.body.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
/** A datetime-local value, in local time as the picker gives it. */
const local = (ms) => {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  document.body.replaceChildren();
  delete window.HTMLDialogElement.prototype.showModal;
});

describe('<neodigm-demo-gate> LOCKED', () => {
  test('is the default: a scrim over the viewport and a modal asking for a key', () => {
    const { el, log, $ } = mount();
    assert.equal(el.state, 'LOCKED');
    assert.equal(el.getAttribute('state'), 'LOCKED');
    assert.ok($('dialog').open);
    assert.equal($('.lock').hidden, false);
    assert.equal($('.admin').hidden, true);
    assert.equal($('#title').textContent, 'Enter your demo key');
    const css = $('style').textContent;
    assert.match(css, /:host \{\s*position: fixed;\s*inset: 0;[^}]*background: black;/);
    assert.match(css, /dialog::backdrop \{ background: black; \}/);
    assert.match(css, /:host\(\[state="OPENED"\]\)[^{]*\{ display: none; \}/);
    assert.deepEqual(log, []);
  });

  test('starting announces nothing, even to a listener already waiting', () => {
    const heard = [];
    const hear = (e) => heard.push(e.detail.state);
    document.addEventListener('neodigm-demo-gate-state', hear);
    try { mount(); } finally { document.removeEventListener('neodigm-demo-gate-state', hear); }
    assert.deepEqual(heard, []);
  });

  test('disables the context menu while locked, and only then', () => {
    const { el } = mount();
    assert.equal(rightClick(), false, 'prevented');
    el.unlock(live());
    assert.equal(rightClick(), true);
    el.remove();
    document.body.append(document.createElement('p'));
    assert.equal(rightClick(), true, 'and not once it is gone');
  });

  test('a valid key opens it, remembers the key, and announces OPENED', () => {
    const { el, log, $ } = mount();
    const key = live();
    $('[name="key"]').value = ` ${key} `;
    submit($('.lock'));
    assert.equal(el.state, 'OPENED');
    assert.equal($('dialog').open, false);
    assert.equal(window.localStorage.getItem('n55-demo-gate'), key);
    assert.equal($('[name="key"]').value, '', 'the field is cleared');
    assert.deepEqual(log, ['OPENED']);
  });

  test('a bad, early or expired key keeps it locked and says why', () => {
    const { el, $ } = mount();
    const cases = [
      ['not a key', /not valid/],
      [makeGateKey(Date.now() + HOUR, Date.now() + 2 * HOUR), /opens on/],
      [makeGateKey(Date.now() - 2 * HOUR, Date.now() - HOUR), /expired on/]
    ];
    for (const [key, said] of cases) {
      $('[name="key"]').value = key;
      submit($('.lock'));
      assert.equal(el.state, 'LOCKED', key);
      assert.match($('.message').textContent, said);
      assert.equal($('.message').getAttribute('role'), 'alert');
    }
    assert.equal(window.localStorage.getItem('n55-demo-gate'), null);
  });

  test('a remembered valid key opens it on load; an expired one is forgotten', () => {
    window.localStorage.setItem('n55-demo-gate', live());
    assert.equal(mount().el.state, 'OPENED');
    window.localStorage.setItem('n55-demo-gate', makeGateKey(Date.now() - 2 * HOUR, Date.now() - HOUR));
    assert.equal(mount().el.state, 'LOCKED');
    assert.equal(window.localStorage.getItem('n55-demo-gate'), null);
  });

  test('storage-key names where the key is remembered', () => {
    const { el } = mount('storage-key="acme"');
    el.unlock(live());
    assert.ok(window.localStorage.getItem('acme'));
    assert.equal(window.localStorage.getItem('n55-demo-gate'), null);
  });

  test('locks again when the key expires', async () => {
    const { el, log } = mount();
    assert.equal(el.unlock(makeGateKey(Date.now() - HOUR, Date.now() + 1000)), 'valid');
    assert.equal(el.state, 'OPENED');
    await tick(1100);
    assert.equal(el.state, 'LOCKED');
    assert.deepEqual(log, ['OPENED', 'LOCKED']);
    assert.equal(window.localStorage.getItem('n55-demo-gate'), null);
  });

  test('lock() forgets the key; unlock() reports without opening when not valid', () => {
    const { el } = mount();
    assert.equal(el.unlock('nope'), 'malformed');
    assert.equal(el.state, 'LOCKED');
    el.shadowRoot.querySelector('[name="key"]').value = 'nope';
    submit(el.shadowRoot.querySelector('.lock'));
    el.unlock(live());
    el.lock();
    assert.equal(el.state, 'LOCKED');
    assert.equal(el.shadowRoot.querySelector('.message').textContent, '', 'no stale complaint');
    assert.equal(window.localStorage.getItem('n55-demo-gate'), null);
    assert.ok(el.shadowRoot.querySelector('dialog').open);
  });

  test('Escape cannot dismiss it, and a dialog closed anyway reopens', () => {
    const opened = [];
    window.HTMLDialogElement.prototype.showModal = function () { opened.push(this); this.setAttribute('open', ''); };
    const { el, $ } = mount();
    assert.equal(opened.length, 1, 'shown as a modal where the browser can');
    const cancel = new window.Event('cancel', { cancelable: true });
    $('dialog').dispatchEvent(cancel);
    assert.ok(cancel.defaultPrevented);
    $('dialog').removeAttribute('open');
    $('dialog').dispatchEvent(new window.Event('close'));
    assert.equal(opened.length, 2);
    assert.equal(el.state, 'LOCKED');
  });

  test('the OK button takes the host theme\'s legible shade, for every theme', () => {
    const css = mount().$('style').textContent;
    for (const name of THEME_NAMES) {
      assert.ok(css.includes(`:host([data-n55-theme="${name}"]) button {\n    background: var(--n55-${name}-legible);\n    color: var(--n55-${name}-legible-ink);`), name);
    }
  });
});

describe('<neodigm-demo-gate> presenter links', () => {
  function withLinks(inner, attrs = '') {
    document.body.innerHTML = `<neodigm-demo-gate ${attrs}>${inner}</neodigm-demo-gate>`;
    const el = document.querySelector('neodigm-demo-gate');
    return { el, $: (q) => el.shadowRoot.querySelector(q), links: () => [...el.shadowRoot.querySelectorAll('.links a')] };
  }
  const flush = () => tick();   // MutationObserver callbacks run as microtasks

  test('each <a href> child shows below OK, opening in a new tab', () => {
    const { el, $, links } = withLinks(
      '<a href="https://example.com/overview">Watch the overview</a><a href="/pricing"> Pricing </a>');
    const shown = links();
    assert.equal(shown.length, 2);
    assert.equal($('.links').hidden, false);
    assert.deepEqual(shown.map((a) => a.getAttribute('href')), ['https://example.com/overview', new URL('/pricing', document.baseURI).href]);
    for (const a of shown) {
      assert.equal(a.target, '_blank');
      assert.equal(a.rel, 'noopener');
      assert.equal(a.getAttribute('part'), 'link');
    }
    assert.equal(shown[0].firstChild.textContent, 'Watch the overview');
    assert.equal(shown[1].firstChild.textContent, 'Pricing');
    assert.match(shown[0].textContent, /\(opens in a new tab\)$/);
    // Below OK: the links come after the key form in the modal.
    const order = [...$('dialog').children];
    assert.ok(order.indexOf($('.links')) > order.indexOf($('.lock')));
    // The page's own anchors are left as written.
    assert.equal(el.querySelector('a').hasAttribute('target'), false);
  });

  test('no links, no space: the list stays hidden', () => {
    const { $ } = withLinks('<a>no href</a><span><a href="/nested">nested</a></span>');
    assert.equal($('.links').childElementCount, 0);
    assert.equal($('.links').hidden, true);
  });

  test('LOCKED only: not in ADMIN, and gone once OPENED', () => {
    window.history.replaceState(null, '', '/?admin=true');
    const admin = withLinks('<a href="/v">Video</a>');
    assert.equal(admin.el.state, 'ADMIN');
    assert.equal(admin.$('.links').hidden, true);
    window.history.replaceState(null, '', '/');
    const { el, $ } = withLinks('<a href="/v">Video</a>');
    assert.equal($('.links').hidden, false);
    el.unlock(live());
    assert.equal(el.state, 'OPENED');
    el.lock();
    assert.equal($('.links').hidden, false, 'locking again shows them again');
  });

  test('follows the children: added, edited and removed links redraw', async () => {
    const { el, $, links } = withLinks('');
    assert.equal($('.links').hidden, true);
    const a = Object.assign(document.createElement('a'), { href: 'https://example.com/a', textContent: 'A' });
    el.append(a);
    await flush();
    assert.deepEqual(links().map((l) => l.firstChild.textContent), ['A']);
    assert.equal($('.links').hidden, false);
    a.textContent = 'Demo reel';
    await flush();
    assert.equal(links()[0].firstChild.textContent, 'Demo reel');
    a.href = 'https://example.com/reel';   // on its own: an attribute change, nothing else
    await flush();
    assert.equal(links()[0].getAttribute('href'), 'https://example.com/reel');
    a.remove();
    await flush();
    assert.equal(links().length, 0);
    assert.equal($('.links').hidden, true);
  });

  test('stops watching once removed', async () => {
    const { el, links } = withLinks('<a href="/one">One</a>');
    el.remove();
    el.append(Object.assign(document.createElement('a'), { href: '/two', textContent: 'Two' }));
    await flush();
    assert.equal(links().length, 1);
  });
});

describe('<neodigm-demo-gate> palette', () => {
  test('checks a tick after connecting, so installTheme() just after it counts', async () => {
    const seen = [];
    const warn = console.warn;
    console.warn = (m) => seen.push(String(m));
    try {
      resetPaletteWarning();
      mount('data-n55-theme="brand"');
      installTheme();
      await tick();
      assert.deepEqual(seen, []);
      document.getElementById('n55-theme-tokens').remove();
      mount('data-n55-theme="brand"');
      await tick();
      assert.equal(seen.length, 1);
      assert.match(seen[0], /<neodigm-demo-gate>/);
    } finally { console.warn = warn; }
  });
});

describe('<neodigm-demo-gate> ADMIN', () => {
  test('?admin=true starts it in ADMIN, over a remembered key', () => {
    window.localStorage.setItem('n55-demo-gate', live());
    window.history.replaceState(null, '', '/?admin=true');
    const { el, $ } = mount();
    assert.equal(el.state, 'ADMIN');
    assert.ok($('dialog').open);
    assert.equal($('.admin').hidden, false);
    assert.equal($('.lock').hidden, true);
    assert.equal($('#title').textContent, 'Generate a demo key');
    assert.equal($('[name="from"]').type, 'datetime-local');
    assert.equal($('[name="to"]').type, 'datetime-local');
    assert.equal(rightClick(), true, 'the context menu is disabled only while LOCKED');
    assert.equal(el.unlock(live()), 'valid');
    assert.equal(el.state, 'ADMIN', 'a key does not leave ADMIN');
  });

  test('only admin=true: anything else is LOCKED', () => {
    window.history.replaceState(null, '', '/?admin=1');
    assert.equal(mount().el.state, 'LOCKED');
  });

  test('two valid times and OK generate a key for exactly that window', () => {
    window.history.replaceState(null, '', '/?admin=true');
    const { el, $ } = mount();
    const keys = [];
    el.addEventListener('neodigm-demo-gate-key', (e) => keys.push(e.detail));
    const from = new Date(2027, 2, 1, 9, 30).getTime();
    const to = new Date(2027, 2, 8, 17, 0).getTime();
    $('[name="from"]').value = local(from);
    $('[name="to"]').value = local(to);
    submit($('.admin'));
    const key = el.generatedKey;
    assert.deepEqual(readGateKey(key), { from: from / 1000, to: to / 1000 });
    assert.equal(key.split(GATE_SEPARATOR).length, 3);
    assert.equal($('[name="generated"]').value, key);
    assert.equal($('.result').hidden, false);
    assert.deepEqual(keys, [{ key, from: from / 1000, to: to / 1000 }]);
    assert.equal(checkGateKey(key, from), 'valid');
    assert.equal(el.state, 'ADMIN', 'it stays in ADMIN');
  });

  test('missing or reversed times generate nothing and say why', () => {
    window.history.replaceState(null, '', '/?admin=true');
    const { el, $ } = mount();
    submit($('.admin'));
    assert.match($('.message').textContent, /Choose a From and a To/);
    $('[name="from"]').value = local(new Date(2027, 2, 8).getTime());
    $('[name="to"]').value = local(new Date(2027, 2, 1).getTime());
    submit($('.admin'));
    assert.match($('.message').textContent, /later than From/);
    $('[name="to"]').value = $('[name="from"]').value;
    $('.message').textContent = '';
    submit($('.admin'));
    assert.match($('.message').textContent, /later than From/, 'the same minute');
    assert.equal(el.generatedKey, '');
    assert.equal($('.result').hidden, true);
  });

  test('Copy writes the key, invisible separators and all, to the clipboard', async () => {
    window.history.replaceState(null, '', '/?admin=true');
    const { el, $ } = mount();
    const written = [];
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText: async (t) => { written.push(t); } }, configurable: true
    });
    try {
      $('[name="from"]').value = local(new Date(2027, 2, 1).getTime());
      $('[name="to"]').value = local(new Date(2027, 2, 2).getTime());
      submit($('.admin'));
      $('.copy').click();
      await tick();
      assert.deepEqual(written, [el.generatedKey]);
      assert.equal($('.message').textContent, 'Key copied.');
    } finally {
      delete window.navigator.clipboard;
    }
  });

  test('a key generated in ADMIN opens a LOCKED gate', () => {
    window.history.replaceState(null, '', '/?admin=true');
    const admin = mount();
    admin.$('[name="from"]').value = local(Date.now() - HOUR);
    admin.$('[name="to"]').value = local(Date.now() + HOUR);
    submit(admin.$('.admin'));
    const key = admin.el.generatedKey;
    window.history.replaceState(null, '', '/');
    const { el, $ } = mount();
    $('[name="key"]').value = key;
    submit($('.lock'));
    assert.equal(el.state, 'OPENED');
  });
});
