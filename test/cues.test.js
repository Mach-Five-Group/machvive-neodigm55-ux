import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../src/wc/neodigm-toast/neodigm-toast.js';
import '../src/wc/neodigm-sodapop/neodigm-sodapop.js';
import '../src/wc/neodigm-poptart/neodigm-poptart.js';
import '../src/wc/neodigm-wired4sound/neodigm-wired4sound.js';
import { FakeAudioContext } from './fake-audio.js';
import { CUE_EVENT, cue } from '../src/conductor/cue.js';
import { SOUND_PRESETS, SOUND_VOLUME, SOUND_LEVELS, fromZzfx, pitchCurve } from '../src/conductor/sound.js';
import { setMotionAllowed, resetMotion, resetTitle } from '../src/conductor/index.js';

const gesture = () => document.dispatchEvent(new window.Event('pointerdown'));
const add = (tag, attrs = {}) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
};
const template = (id, attrs = {}) => {
  const t = document.createElement('template');
  t.id = id;
  for (const [k, v] of Object.entries(attrs)) t.setAttribute(`data-n55-sodapop-${k}`, v);
  t.innerHTML = `<p>${id}</p>`;
  document.body.append(t);
  return t;
};

/** Every cue that reaches the window, in order. */
let heard;
const onCue = (ev) => heard.push({ ...ev.detail, from: ev.target.localName });

/** The out gain of each sound played: the gain node connected to the destination. */
const outs = () => FakeAudioContext.made.flatMap((c) => c.of('gain').filter((g) => g.to.includes(c.destination)));

let vibrations;
beforeEach(() => {
  document.body.replaceChildren();
  resetMotion();
  resetTitle();
  heard = [];
  window.addEventListener(CUE_EVENT, onCue);
  FakeAudioContext.made.length = 0;
  window.AudioContext = FakeAudioContext;
  vibrations = [];
  window.navigator.vibrate = (p) => { vibrations.push(p); return true; };
});
afterEach(() => {
  window.removeEventListener(CUE_EVENT, onCue);
  document.body.replaceChildren();
  delete window.AudioContext;
  delete window.navigator.vibrate;
});

describe('cue()', () => {
  test('dispatches a bubbling, composed, cancelable event carrying the sound', () => {
    const host = add('div');
    const root = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('span');
    root.append(inner);
    let seen;
    document.addEventListener(CUE_EVENT, (ev) => { seen = ev; }, { once: true });
    assert.equal(cue(inner, 4, { level: 'loud', vibrate: [9] }), true);
    assert.equal(seen.target, host, 'it crossed the shadow boundary');
    assert.equal(seen.cancelable, true);
    assert.deepEqual(seen.detail, { sound: 4, level: 'loud', vibrate: [9] });
  });

  test('defaults to normal, leaves vibrate out unless asked, and reports a cancel', () => {
    const el = add('div');
    el.addEventListener(CUE_EVENT, (ev) => ev.preventDefault(), { once: true });
    assert.equal(cue(el, 2), false);
    assert.deepEqual(heard.at(-1), { sound: 2, level: 'normal', from: 'div' });
    assert.equal(cue(null, 2), false, 'no target, no event and no error');
  });
});

describe('the components ask for the original\'s sounds', () => {
  test('a toast: sound 1, quiet, with a buzz, each time a message shows', async () => {
    setMotionAllowed(false);
    const toast = add('neodigm-toast');
    toast.show('one', { duration: 5 });
    toast.show('two', { duration: 5 });
    assert.equal(heard.length, 1, 'the second waits in the queue, silent');
    // Poll rather than sleep a fixed time: under load the queue can take longer
    // than any short sleep to move on, and a fixed 30ms failed that way.
    for (let waited = 0; heard.length < 2 && waited < 1000; waited += 10) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.deepEqual(heard, [
      { sound: 1, level: 'quiet', vibrate: [48, 56], from: 'neodigm-toast' },
      { sound: 1, level: 'quiet', vibrate: [48, 56], from: 'neodigm-toast' }
    ]);
  });

  test('a SodaPop: 7 on open, 3 on close', () => {
    template('a');
    const pop = add('neodigm-sodapop');
    pop.show('a');
    assert.deepEqual(heard, [{ sound: 7, level: 'quiet', vibrate: [16, 8], from: 'neodigm-sodapop' }]);
    pop.close();
    assert.deepEqual(heard.at(-1), { sound: 3, level: 'quiet', vibrate: [8, 16], from: 'neodigm-sodapop' });
    assert.equal(heard.length, 2);
    pop.close();
    assert.equal(heard.length, 2, 'closing nothing is silent');
  });

  test('a SodaPop replacing another sounds only its open', () => {
    template('a');
    template('b');
    const pop = add('neodigm-sodapop');
    pop.show('a');
    pop.show('b');
    assert.deepEqual(heard.map((c) => c.sound), [7, 7]);
  });

  test('a vetoed open or close is silent', () => {
    template('a');
    const pop = add('neodigm-sodapop');
    pop.addEventListener('neodigm-sodapop-open', (ev) => ev.preventDefault(), { once: true });
    pop.show('a');
    assert.equal(heard.length, 0);
    pop.show('a');
    pop.addEventListener('neodigm-sodapop-close', (ev) => ev.preventDefault(), { once: true });
    pop.close();
    assert.deepEqual(heard.map((c) => c.sound), [7]);
  });

  test('a SodaPop shake: 13, quiet, even with motion off; nothing while closed', () => {
    template('a');
    const pop = add('neodigm-sodapop');
    pop.shake();
    assert.equal(heard.length, 0);
    pop.show('a');
    setMotionAllowed(false);
    pop.shake();
    assert.deepEqual(heard.at(-1), { sound: 13, level: 'quiet', vibrate: [48, 32, 8], from: 'neodigm-sodapop' });
    assert.ok(!pop.shadowRoot.querySelector('.pop').classList.contains('shake'), 'but it did not move');
  });

  test('a modal SodaPop refusing the scrim shakes, and says so', () => {
    template('m', { modal: 'true' });
    const pop = add('neodigm-sodapop');
    pop.show('m');
    pop.shadowRoot.querySelector('.scrim').click();
    assert.ok(pop.open);
    assert.deepEqual(heard.map((c) => c.sound), [7, 13]);
  });
});

describe('Poptart asks for the original\'s one sound', () => {
  test('a shake: 13, quiet, even with motion off; open, close and a closed shake are silent', () => {
    const trigger = add('button');
    const pop = add('neodigm-poptart', { id: 'p' });
    pop.shake();
    pop.show(trigger);
    assert.ok(pop.open);
    pop.close();
    assert.equal(heard.length, 0, 'the original played nothing on open or close');
    pop.show(trigger);
    setMotionAllowed(false);
    pop.shake();
    assert.deepEqual(heard, [{ sound: 13, level: 'quiet', vibrate: [48, 32, 8], from: 'neodigm-poptart' }]);
    assert.ok(!pop.shadowRoot.querySelector('.popup').classList.contains('shake'), 'but it did not move');
  });
});

describe('<neodigm-wired4sound> plays the cues', () => {
  test('a toast\'s sound is preset 1 at the quiet level, and it buzzes', () => {
    add('neodigm-wired4sound');
    gesture();
    const random = Math.random;
    Math.random = () => 0.5;
    try { add('neodigm-toast').show('hi'); } finally { Math.random = random; }
    assert.deepEqual(outs().map((g) => g.gain.value), [SOUND_VOLUME * SOUND_LEVELS.quiet]);
    const [osc] = FakeAudioContext.made[0].of('oscillator');
    assert.deepEqual(osc.frequency.curves[0].curve, pitchCurve(fromZzfx(SOUND_PRESETS[1]), () => 0.5));
    assert.deepEqual(vibrations, [[48, 56]]);
  });

  test('with none on the page, a component makes no sound', () => {
    gesture();
    template('a');
    add('neodigm-sodapop').show('a');
    add('neodigm-toast').show('hi');
    assert.equal(heard.length, 2, 'the cues went out');
    assert.equal(FakeAudioContext.made.length, 0, 'and nobody played them');
    assert.deepEqual(vibrations, []);
  });

  test('a cancelled cue is silent, wherever on the page it was cancelled', () => {
    add('neodigm-wired4sound');
    gesture();
    const stop = (ev) => ev.preventDefault();
    document.addEventListener(CUE_EVENT, stop);
    try { add('neodigm-toast').show('hi'); } finally { document.removeEventListener(CUE_EVENT, stop); }
    assert.equal(outs().length, 0);
    assert.deepEqual(vibrations, []);
  });

  test('a component themed disabled is silent', () => {
    add('neodigm-wired4sound');
    gesture();
    add('neodigm-toast', { 'data-n55-theme': 'disabled' }).show('hi');
    assert.equal(outs().length, 0);
    add('neodigm-toast', { 'data-n55-theme': 'brand' }).show('hi');
    assert.equal(outs().length, 1);
  });

  test('muted, or taken off the page, it plays no cue', () => {
    const w4s = add('neodigm-wired4sound', { muted: '' });
    gesture();
    const toast = add('neodigm-toast');
    toast.show('hi', { duration: 5 });
    assert.equal(outs().length, 0);
    w4s.muted = false;
    w4s.remove();
    template('a');
    add('neodigm-sodapop').show('a');
    assert.equal(outs().length, 0);
    assert.deepEqual(vibrations, []);
  });

  test('with two on the page, an unmuted one plays what a muted one will not', () => {
    add('neodigm-wired4sound', { muted: '' });
    add('neodigm-wired4sound');
    gesture();
    add('neodigm-toast').show('hi');
    assert.equal(outs().length, 1);
    assert.deepEqual(vibrations, [[48, 56]]);
  });

  test('the last one leaving stops listening for cues', () => {
    const w4s = add('neodigm-wired4sound');
    const removed = [];
    const remove = window.removeEventListener;
    window.removeEventListener = function (type, ...rest) { removed.push(type); return remove.call(this, type, ...rest); };
    try { w4s.remove(); } finally { window.removeEventListener = remove; }
    assert.deepEqual(removed, [CUE_EVENT]);
  });

  test('a sound and a vibration each obey the rules of their own method', () => {
    add('neodigm-wired4sound');
    template('a');
    const pop = add('neodigm-sodapop');
    pop.show('a');
    assert.equal(outs().length, 0, 'nothing before the visitor has interacted');
    assert.deepEqual(vibrations, []);
    gesture();
    pop.shake();
    assert.equal(outs().length, 1);
    assert.deepEqual(vibrations, [[48, 32, 8]]);
  });
});
