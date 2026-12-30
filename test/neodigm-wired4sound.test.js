import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../src/wc/neodigm-wired4sound/neodigm-wired4sound.js';
import { FakeAudioContext } from './fake-audio.js';
import { SOUND_PRESETS, SOUND_VOLUME, fromZzfx, pitchCurve } from '../src/conductor/sound.js';

const MouseEvent = globalThis.window.MouseEvent;
const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
const over = (el, from = null) => el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, composed: true, relatedTarget: from }));
const gesture = () => document.dispatchEvent(new window.Event('pointerdown'));

/** The out gain of each sound: the gain node connected to the destination. */
const outs = () => FakeAudioContext.made.flatMap((c) => c.of('gain').filter((g) => g.to.includes(c.destination)));

function mount(html) {
  document.body.innerHTML = html;
  return document.querySelector('neodigm-wired4sound');
}

function warnings() {
  const said = [];
  const warn = console.warn;
  console.warn = (m) => said.push(String(m));
  return { said, restore: () => { console.warn = warn; } };
}

let vibrations;
beforeEach(() => {
  FakeAudioContext.made.length = 0;
  window.AudioContext = FakeAudioContext;
  vibrations = [];
  window.navigator.vibrate = (p) => { vibrations.push(p); return true; };
});
afterEach(() => {
  document.body.replaceChildren();
  delete window.AudioContext;
  delete window.navigator.vibrate;
  delete window.navigator.userActivation;
});

describe('<neodigm-wired4sound>', () => {
  test('draws nothing', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    assert.match(el.shadowRoot.innerHTML, /:host \{ display: none; \}/);
    assert.equal(el.shadowRoot.children.length, 1);
  });

  test('silent until the visitor has interacted, then on', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    assert.equal(el.sound(2), false);
    assert.equal(FakeAudioContext.made.length, 0, 'no context before a gesture');
    gesture();
    assert.equal(el.sound(2), true);
    assert.equal(FakeAudioContext.made.length, 1);
    assert.equal(outs().length, 1);
  });

  test('navigator.userActivation decides, where the browser has it', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    Object.defineProperty(window.navigator, 'userActivation', { value: { hasBeenActive: true }, configurable: true });
    assert.equal(el.sound(2), true, 'already active, no gesture seen here');
    Object.defineProperty(window.navigator, 'userActivation', { value: { hasBeenActive: false }, configurable: true });
    gesture();
    assert.equal(el.sound(2), false, 'the browser says not yet');
  });

  test('plays a preset by index or digits, at the master volume', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    gesture();
    el.sound(5);
    el.sound(' 11 ');
    const [ctx] = FakeAudioContext.made;
    const types = ctx.of('oscillator').map((o) => o.type);
    assert.deepEqual(types, [fromZzfx(SOUND_PRESETS[5]).shape, fromZzfx(SOUND_PRESETS[11]).shape]);
    assert.deepEqual(outs().map((g) => g.gain.value), [SOUND_VOLUME, SOUND_VOLUME]);
  });

  test('plays a ZzFX array or a voice object', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    gesture();
    el.sound([, 0, 333, , .1]);
    el.sound({ shape: 'square', frequency: 444, randomness: 0 });
    const [a, b] = FakeAudioContext.made[0].of('oscillator');
    assert.ok(Math.abs(a.frequency.curves[0].curve[0] - 333) < 1e-3);
    assert.equal(b.type, 'square');
    assert.ok(Math.abs(b.frequency.curves[0].curve[0] - 444) < 1e-3);
  });

  test('quiet and loud change that sound only, and accept the original\'s "QUITE"', () => {
    const el = mount('<neodigm-wired4sound volume="0.26"></neodigm-wired4sound>');
    gesture();
    el.sound(1, { level: 'quiet' });
    el.sound(1, { level: 'QUITE' });
    el.sound(1);
    el.sound(1, { level: 'LOUD' });
    const v = outs().map((g) => +g.gain.value.toFixed(4));
    assert.deepEqual(v, [0.1, 0.1, 0.26, 0.676], 'two quiet sounds do not compound, and the next is back to normal');
  });

  test('volume reads the attribute, falling back to the original\'s', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    assert.equal(el.volume, SOUND_VOLUME);
    el.volume = 0.5;
    assert.equal(el.getAttribute('volume'), '0.5');
    el.setAttribute('volume', 'loud');
    assert.equal(el.volume, SOUND_VOLUME);
    el.setAttribute('volume', '-1');
    assert.equal(el.volume, SOUND_VOLUME);
    el.setAttribute('volume', '0');
    assert.equal(el.volume, 0);
  });

  test('muted stays on the page and plays nothing', () => {
    const el = mount('<neodigm-wired4sound muted></neodigm-wired4sound>');
    gesture();
    assert.equal(el.muted, true);
    assert.equal(el.sound(1), false);
    assert.equal(el.vibrate(), false);
    el.muted = false;
    assert.equal(el.hasAttribute('muted'), false);
    assert.equal(el.sound(1), true);
  });

  test('an unknown sound warns once and plays nothing', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    gesture();
    const w = warnings();
    try {
      assert.equal(el.sound(25), false);
      assert.equal(el.sound(25), false);
      assert.equal(el.sound('boop'), false);
      assert.equal(el.sound(-1), false);
      assert.equal(w.said.filter((m) => m.includes('"25"')).length, 1);
      assert.match(w.said.join('\n'), /no sound "boop"; use 0 to 24/);
    } finally { w.restore(); }
    assert.equal(outs().length, 0);
  });

  test('vibrate uses the device, with the original\'s default pattern', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    assert.equal(el.vibrate(), false, 'not before a gesture');
    gesture();
    assert.equal(el.vibrate(), true);
    assert.equal(el.vibrate([5, 5]), true);
    assert.deepEqual(vibrations, [[8, 32, 48], [5, 5]]);
    delete window.navigator.vibrate;
    assert.equal(el.vibrate(), false, 'no vibration on this device');
  });

  test('one AudioContext per page, woken if suspended, closed when the last element goes', () => {
    const a = mount('<neodigm-wired4sound></neodigm-wired4sound><neodigm-wired4sound></neodigm-wired4sound>');
    const b = document.querySelectorAll('neodigm-wired4sound')[1];
    gesture();
    a.sound(1);
    b.sound(1);
    assert.equal(FakeAudioContext.made.length, 1);
    const [ctx] = FakeAudioContext.made;
    ctx.state = 'suspended';
    a.sound(1);
    assert.equal(ctx.resumed, 1);
    a.remove();
    assert.equal(ctx.closed, false, 'one still on the page');
    b.remove();
    assert.equal(ctx.closed, true);
    assert.equal(b.sound(1), false, 'off the page, no sound');
  });

  test('no Web Audio, no sound and no error', () => {
    delete window.AudioContext;
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    gesture();
    assert.equal(el.sound(1), false);
  });
});

describe('<neodigm-wired4sound> triggers', () => {
  test('data-n55-wired4sound-click plays its sound, from anywhere inside the trigger', () => {
    mount('<neodigm-wired4sound></neodigm-wired4sound><button data-n55-wired4sound-click="11"><b>Go</b></button>');
    gesture();
    click(document.querySelector('b'));
    assert.deepEqual(FakeAudioContext.made[0].of('oscillator').map((o) => o.type), ['square']);
  });

  test('"vibrate" vibrates instead', () => {
    mount('<neodigm-wired4sound></neodigm-wired4sound><button data-n55-wired4sound-click="vibrate">Go</button>');
    gesture();
    click(document.querySelector('button'));
    assert.deepEqual(vibrations, [[8, 32, 48]]);
    assert.equal(FakeAudioContext.made.length, 0);
  });

  test('hover plays once on entering, not again for each child crossed', () => {
    mount(`<neodigm-wired4sound></neodigm-wired4sound>
      <a data-n55-wired4sound-hover="2"><b>x</b><i>y</i></a><p id="out">z</p>`);
    gesture();
    const a = document.querySelector('a');
    const out = document.getElementById('out');
    over(a, out);
    over(document.querySelector('b'), a);
    over(document.querySelector('i'), document.querySelector('b'));
    assert.equal(outs().length, 1);
    over(a, out);
    assert.equal(outs().length, 2, 'leaving and coming back plays again');
  });

  test('a trigger themed disabled is silent', () => {
    mount(`<neodigm-wired4sound></neodigm-wired4sound>
      <button data-n55-wired4sound-click="1" data-n55-theme="disabled">Go</button>`);
    gesture();
    click(document.querySelector('button'));
    assert.equal(outs().length, 0);
  });

  test('triggers work only while an element is on the page, and not while all are muted', () => {
    document.body.innerHTML = '<button data-n55-wired4sound-click="1">Go</button>';
    const button = document.querySelector('button');
    click(button);
    assert.equal(outs().length, 0, 'no element');
    const el = document.createElement('neodigm-wired4sound');
    document.body.append(el);
    gesture();
    click(button);
    assert.equal(outs().length, 1);
    el.muted = true;
    click(button);
    assert.equal(outs().length, 1, 'muted');
    const other = document.createElement('neodigm-wired4sound');
    document.body.append(other);
    click(button);
    assert.equal(outs().length, 2, 'an unmuted one plays though another is muted');
    other.remove();
    el.muted = false;
    el.remove();
    click(button);
    assert.equal(outs().length, 2, 'removed');
  });

  test('a trigger inside a shadow root still plays', () => {
    mount('<neodigm-wired4sound></neodigm-wired4sound><div id="host"></div>');
    gesture();
    const root = document.getElementById('host').attachShadow({ mode: 'open' });
    root.innerHTML = '<button data-n55-wired4sound-click="1">Go</button>';
    click(root.querySelector('button'));
    assert.equal(outs().length, 1);
  });

  test('the pitch it plays is the preset\'s', () => {
    const el = mount('<neodigm-wired4sound></neodigm-wired4sound>');
    gesture();
    const random = Math.random;
    Math.random = () => 0.5;
    try { el.sound(9); } finally { Math.random = random; }
    const [osc] = FakeAudioContext.made[0].of('oscillator');
    assert.deepEqual(osc.frequency.curves[0].curve, pitchCurve(fromZzfx(SOUND_PRESETS[9]), () => 0.5));
  });
});
