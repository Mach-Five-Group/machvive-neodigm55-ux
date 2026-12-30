import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  SOUND_PRESETS, SOUND_VOLUME, SOUND_LEVELS, fromZzfx, voiceDuration,
  pitchCurve, gainCurve, shapeTable, playVoice
} from '../src/conductor/sound.js';
import { FakeAudioContext } from './fake-audio.js';

const half = () => 0.5;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

describe('sound: presets and voices', () => {
  test('the original\'s 25 sounds, frozen, at the original\'s volume', () => {
    assert.equal(SOUND_PRESETS.length, 25);
    assert.ok(Object.isFrozen(SOUND_PRESETS) && SOUND_PRESETS.every(Object.isFrozen));
    assert.deepEqual(Array.from(SOUND_PRESETS[2]), Array.from([, , 1e3, , , .5, , , , , 99, .01, .03]));
    assert.equal(SOUND_VOLUME, 0.022);
    assert.ok(near(SOUND_LEVELS.quiet * SOUND_LEVELS.loud, 1));
  });

  test('a sparse ZzFX array takes ZzFX\'s defaults', () => {
    const v = fromZzfx([]);
    assert.deepEqual(v, {
      shape: 'sine', volume: 1, frequency: 220, randomness: .05,
      attack: 0, decay: 0, sustain: 0, release: .1, sustainVolume: 1,
      slide: 0, deltaSlide: 0, pitchJump: 0, pitchJumpTime: 0, repeat: 0,
      modulation: 0, noise: 0, delay: 0, shapeCurve: 1, tremolo: 0
    });
  });

  test('every field lands where ZzFX put it, slides in hertz per second', () => {
    const v = fromZzfx([2, .1, 440, .01, .2, .3, 2, 1.5, -3, .4, 99, .05, .07, .6, 8, .9, .12, .7, .04, .25]);
    assert.deepEqual(v, {
      shape: 'sawtooth', volume: 2, frequency: 440, randomness: .1,
      attack: .01, decay: .04, sustain: .2, release: .3, sustainVolume: .7,
      slide: -1500, deltaSlide: 200, pitchJump: 99, pitchJumpTime: .05, repeat: .07,
      modulation: 8, noise: .6, delay: .12, shapeCurve: 1.5, tremolo: .25
    });
  });

  test('shapes: ZzFX\'s five, clamped', () => {
    const shape = (i) => fromZzfx([, , , , , , i]).shape;
    assert.deepEqual([0, 1, 2, 3, 4, 9, -1].map(shape), ['sine', 'triangle', 'sawtooth', 'square', 'noise', 'noise', 'sine']);
  });

  test('every preset makes finite curves that start and end silent', () => {
    for (const [i, p] of SOUND_PRESETS.entries()) {
      const v = fromZzfx(p);
      const pitch = pitchCurve(v, half);
      const gain = gainCurve(v);
      assert.ok(pitch.length >= 2 && gain.length === pitch.length, `preset ${i}`);
      assert.ok([...pitch, ...gain].every(Number.isFinite), `preset ${i} finite`);
      assert.equal(gain[0], 0, `preset ${i} starts silent`);
      assert.equal(gain.at(-1), 0, `preset ${i} ends silent`);
      assert.ok(voiceDuration(v) > 0);
    }
  });
});

describe('sound: pitch', () => {
  const base = { ...fromZzfx([]), randomness: 0, frequency: 400, sustain: .5 };

  test('randomness spreads the start pitch both ways', () => {
    const v = { ...base, randomness: .1 };
    assert.ok(near(pitchCurve(v, () => 0)[0], 360, 1e-3));
    assert.ok(near(pitchCurve(v, () => 1)[0], 440, 1e-3));
    assert.ok(near(pitchCurve(v, half)[0], 400, 1e-3));
  });

  test('slide moves it at hertz per second, and deltaSlide accelerates that', () => {
    const v = { ...base, slide: 1000 };
    const c = pitchCurve(v, half);
    const dt = voiceDuration(v) / (c.length - 1);
    assert.ok(near(c[100], 400 + 1000 * 100 * dt, 1e-2));
    const a = pitchCurve({ ...base, deltaSlide: 1000 }, half);
    assert.ok(a[200] - a[100] > a[100] - a[0], 'accelerating');
  });

  test('a pitch jump lands once, after its time', () => {
    const v = { ...base, pitchJump: 100, pitchJumpTime: .1 };
    const c = pitchCurve(v, half);
    const dt = voiceDuration(v) / (c.length - 1);
    assert.ok(near(c[Math.floor(.09 / dt)], 400, 1e-3));
    assert.ok(near(c[Math.ceil(.12 / dt)], 500, 1e-3));
    assert.ok(near(c.at(-1), 500, 1e-3), 'only once without repeat');
  });

  test('repeat resets the slide, and re-arms the jump on a higher base', () => {
    const slid = pitchCurve({ ...base, slide: 1000, repeat: .1 }, half);
    const dt = voiceDuration(base) / (slid.length - 1);
    assert.ok(near(slid[Math.ceil(.1 / dt) + 1], 400, 2), 'back to the start pitch');
    const accel = pitchCurve({ ...base, deltaSlide: 4000, repeat: .1 }, half);
    const r = Math.ceil(.1 / dt) + 1;
    assert.ok(near(accel[r + 10] - accel[r], accel[10] - accel[0], 0.05), 'the acceleration restarts too');
    const jumped = pitchCurve({ ...base, pitchJump: 100, pitchJumpTime: .02, repeat: .1 }, half);
    assert.ok(near(jumped[Math.ceil(.15 / dt)], 600, 1e-3), 'jumped again after the reset');
  });

  test('modulation swings it by a cosine', () => {
    const v = { ...base, modulation: 10 };
    const c = pitchCurve(v, half);
    const dt = voiceDuration(v) / (c.length - 1);
    assert.ok(near(c[0], 400, 1e-3));
    assert.ok(near(c[Math.round(.05 / dt)], -400, 5), 'half a cycle at 10 Hz');
  });
});

describe('sound: loudness', () => {
  const v = { ...fromZzfx([]), attack: .1, decay: .1, sustain: .1, release: .1, sustainVolume: .5, volume: 2 };

  test('attack, decay to sustain, hold, release, times the voice\'s volume', () => {
    const g = gainCurve(v);
    const dt = voiceDuration(v) / (g.length - 1);
    const at = (t) => g[Math.round(t / dt)];
    assert.ok(near(at(.05), 1, .02), 'halfway up');
    assert.ok(near(at(.1), 2, .02), 'peak');
    assert.ok(near(at(.15), 1.5, .02), 'halfway down to sustain');
    assert.ok(near(at(.25), 1, .02), 'sustain');
    assert.ok(near(at(.35), .5, .02), 'halfway released');
  });

  test('tremolo cycles once per repeat', () => {
    const plain = gainCurve({ ...v, repeat: .2 });
    const t = gainCurve({ ...v, repeat: .2, tremolo: .5 });
    const dt = voiceDuration(v) / (t.length - 1);
    // At 0.25s the wobble peaks at 1, which alone cannot tell tremolo from none.
    const i = Math.round(.25 / dt);
    assert.ok(near(t[i] / plain[i], 1 - .5 + .5 * Math.sin(2 * Math.PI * .25 / .2), .02));
    const j = Math.round(.3 / dt);
    assert.ok(near(t[j] / plain[j], .5, .03), 'half way through a cycle, half the swing');
  });

  test('an instant attack or release still ramps, so it does not click', () => {
    const g = gainCurve({ ...fromZzfx([]), attack: 0, release: 0, sustain: .1 });
    assert.equal(g[0], 0);
    assert.ok(g[1] > 0 && g[1] < 1, 'ramped in');
    assert.equal(g.at(-1), 0);
  });

  test('shapeTable is sign(x)·|x|^k', () => {
    const t = shapeTable(2, 5);
    assert.deepEqual([...t], [-1, -0.25, 0, 0.25, 1]);
  });
});

describe('sound: playVoice', () => {
  test('an oscillator with the pitch curve, through the envelope, at the given gain', () => {
    const ctx = new FakeAudioContext();
    const v = { ...fromZzfx([, 0, 300, , .1, , 2]) };
    const { duration } = playVoice(ctx, v, { gain: .5, random: half });
    const [osc] = ctx.of('oscillator');
    assert.equal(osc.type, 'sawtooth');
    assert.deepEqual(osc.frequency.curves[0].curve, pitchCurve(v, half));
    assert.equal(osc.frequency.curves[0].start, 1);
    assert.equal(osc.frequency.curves[0].duration, duration);
    const [env, out] = ctx.of('gain');
    assert.deepEqual(env.gain.curves[0].curve, gainCurve(v));
    assert.equal(out.gain.value, .5);
    assert.deepEqual(osc.to, [env]);
    assert.deepEqual(env.to, [out]);
    assert.deepEqual(out.to, [ctx.destination]);
    assert.equal(osc.started, 1);
    assert.equal(osc.stopped, 1 + duration);
  });

  test('noise is filtered at the pitch, so it still sweeps', () => {
    const ctx = new FakeAudioContext();
    playVoice(ctx, fromZzfx([, 0, 900, , .1, , 4]), { random: half });
    assert.equal(ctx.of('oscillator').length, 0);
    const [src] = ctx.of('buffer');
    const [band] = ctx.of('biquad');
    assert.equal(src.loop, true);
    assert.equal(band.type, 'bandpass');
    assert.deepEqual(src.to, [band]);
    assert.ok(near(band.frequency.curves[0].curve[0], 900, 1e-3));
  });

  test('a shape curve goes through a wave shaper', () => {
    const ctx = new FakeAudioContext();
    playVoice(ctx, fromZzfx([, , , , , , , 2]));
    const [shaper] = ctx.of('shaper');
    assert.deepEqual(shaper.curve, shapeTable(2));
    assert.deepEqual(ctx.of('oscillator')[0].to, [shaper]);
    const none = new FakeAudioContext();
    playVoice(none, fromZzfx([]));
    assert.equal(none.of('shaper').length, 0, 'a curve of 1 needs none');
  });

  test('ZzFX noise on a tone mixes in filtered noise', () => {
    const ctx = new FakeAudioContext();
    playVoice(ctx, fromZzfx([, , , , , , , , , , , , , .6]));
    assert.equal(ctx.of('buffer').length, 1);
    const mix = ctx.of('gain').find((g) => near(g.gain.value, .3));
    assert.ok(mix, 'at half its amount');
  });

  test('delay is ZzFX\'s echo: half dry, half delayed and fed back', () => {
    const ctx = new FakeAudioContext();
    playVoice(ctx, fromZzfx([, , , , , , , , , , , , , , , , .2]));
    const [line] = ctx.of('delay');
    assert.equal(line.delayTime.value, .2);
    const halves = ctx.of('gain').filter((g) => g.gain.value === .5);
    assert.equal(halves.length, 3);
    const feedback = halves.find((g) => g.to.includes(line));
    assert.ok(feedback && line.to.includes(feedback), 'fed back');
  });

  test('cleans up after itself, and stop() ends it early', () => {
    const ctx = new FakeAudioContext();
    const played = playVoice(ctx, fromZzfx([]));
    ctx.of('oscillator')[0].onended();
    assert.ok(ctx.nodes.every((n) => n.disconnected));
    const again = new FakeAudioContext();
    playVoice(again, fromZzfx([])).stop();
    assert.ok(again.nodes.every((n) => n.disconnected));
    assert.ok(played.duration > 0);
  });
});
