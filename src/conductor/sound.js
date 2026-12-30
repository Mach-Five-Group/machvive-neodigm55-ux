/**
 * Synthetic UI sound on native Web Audio nodes: the original's Wired4Sound.
 *
 * The original rendered every sound sample by sample on the main thread with
 * ZzFX Micro, then played the buffer. Here an oscillator (or filtered noise)
 * makes the sound on the audio thread, and the main thread only computes two
 * short curves, pitch and volume, from the same twenty parameters. Sounds are
 * close to the original's, not identical: ZzFX's bit crush has no node
 * equivalent and is dropped, and its noise and shapes are approximated.
 *
 * The voice maths is pure, so it runs in Node. Only `playVoice` touches an
 * AudioContext, and only the one it is given.
 */

/**
 * The original's 25 sounds, as ZzFX parameter arrays (`[volume, randomness,
 * frequency, attack, sustain, release, shape, shapeCurve, slide, deltaSlide,
 * pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay,
 * sustainVolume, decay, tremolo]`). Pages address them by index.
 */
export const SOUND_PRESETS = Object.freeze([
  [, , 625, .05, .14, .17, , 0, -3.8, -1.7, 150, , .06, .1, -1, , , .76, .08],
  [, , 1675, , .06, .24, 1, 1.82, , , 837, .06],
  [, , 1e3, , , .5, , , , , 99, .01, .03],
  [, , 129, .01, , .15, , , , , , , , 5],
  [1.01, , 561, .05, .17, .39, , .78, 5.8, 1.9, , , .17, , , , , .66, .08, .4],
  [, .5, 847, .02, .3, .9, 1, 1.67, , , -294, .04, .13, , , , .1],
  [, , 172, .8, , .8, 1, .76, 7.7, 3.73, -482, .08, .15, , .14],
  [, , 20, .04, , .6, , 1.31, , , -990, .06, .17, , , .04, .07],
  [2.11, 0, 73.41619, .01, .9, .27, , .51, , , 50, -0.01, .26, , , -0.2, .16, .53, .13, .07],
  [, , 537, .02, .02, .22, 1, 1.59, -6.98, 4.97],
  [1.5, .5, 270, , .1, , 1, 1.5, , , , , , , , .1, .01],
  [1.99, , 1477, .14, , 0, 3, .01, , , , , .07, , , , .39, .61, .05],
  [, , 646, , .16, .08, 1, 1.5, -15, , 938, .06, , , -64, , , , .18],
  [1.44, , 666, .1, .15, .32, , 1.15, , , , , .13, , 4.3, , .19, .77, .27],
  [1.99, , 135, .09, .25, .13, 1, .05, -0.3, , 46, .05, .12, .3, , , .36, , .01, .62],
  [1.82, , 1442, .21, , .23, 4, .12, -10, , -846, .01, , .1, , , .17, .12, .12],
  [3, , 1583, .01, , .02, 4, .02, 49, -2, , , .01, .1, , , .04, .59, , .01],
  [3, 6, 239, .01, .29, .5, 1, 1.11, -8.6, 0, -1, .19, .11, .1, 50, 0, 0, .45, .14, .18],
  [3, 6, 144, .06, .22, .28, 0, 1.1, -2.4, -0.1, 56, .12, .13, 0, 31, 0, 0, .47, .12, .32],
  [24, 0, 65.41, 0, .04, .24, 0, 1.48, -0.2, .2, -200, 0, .02, 0, 0, -0.1, .13, .06, .01, .37],
  [3, .05, 153, 0, .08, 0, 4, .1, 62, 0, 0, 0, 0, 0, 0, 0, 0, .58, .02, 0],
  [3, .05, 1361, .01, .01, .18, 4, .02, 0, 5.3, 0, 0, 0, 0, 0, 0, .01, .35, .1, 0],
  [3, .05, 2, .08, .05, 0, 2, .12, 4, 90, 572, .02, 0, 0, 0, 0, .06, 1, 0, 0],
  [3, .05, 898, .01, .02, .03, 2, 1.95, -0.2, .2, 368, .04, .02, -0.1, 0, 0, .13, 1.4, .02, .02],
  [10, .05, 366, 0, .18, .47, 1, .65, .4, .2, 0, 0, .09, .1, 3, -0.1, .03, -0.19, .07, .27]
].map((p) => Object.freeze(p)));

/** The original's master volume, `W4S_VOLUME`. */
export const SOUND_VOLUME = 0.022;

/** Per-call loudness, the original's `"QUITE"` and `"LOUD"` (either spelling works). */
export const SOUND_LEVELS = Object.freeze({ quiet: 1 / 2.6, normal: 1, loud: 2.6 });

/** ZzFX shape index → what makes it here. Its tan and cubed-sine shapes are approximated. */
const SHAPES = Object.freeze(['sine', 'triangle', 'sawtooth', 'square', 'noise']);

/** Curve points per second: enough for ZzFX's fastest modulation, 64 Hz. */
const RESOLUTION = 1000;
/** Shortest edge, in seconds: an instant start or stop clicks. */
const EDGE = 0.004;

/**
 * A ZzFX parameter array as a voice: named fields in seconds and hertz.
 * Missing entries take ZzFX's defaults, so the original's sparse arrays work.
 *
 * @param {ArrayLike<number|undefined>} params
 */
export function fromZzfx(params) {
  const [
    volume = 1, randomness = .05, frequency = 220, attack = 0, sustain = 0, release = .1,
    shape = 0, shapeCurve = 1, slide = 0, deltaSlide = 0, pitchJump = 0, pitchJumpTime = 0,
    repeat = 0, noise = 0, modulation = 0, , delay = 0, sustainVolume = 1, decay = 0, tremolo = 0
  ] = Array.from(params ?? []);
  return {
    shape: SHAPES[Math.min(Math.max(Math.trunc(shape), 0), SHAPES.length - 1)] ?? 'sine',
    volume, frequency, randomness,
    attack, decay, sustain, release, sustainVolume,
    // ZzFX's slide is per-sample radians; as hertz it is 500 per unit, per second.
    slide: slide * 500, deltaSlide: deltaSlide * 500,
    pitchJump, pitchJumpTime, repeat,
    modulation, noise, delay, shapeCurve, tremolo
  };
}

/** Seconds the voice sounds, before any echo. */
export function voiceDuration(voice) {
  return Math.max(voice.attack, EDGE) + voice.decay + voice.sustain + Math.max(voice.release, EDGE);
}

const points = (seconds) => Math.min(Math.max(Math.ceil(seconds * RESOLUTION), 2), 8192);

/**
 * The voice's pitch over its duration, in hertz, as ZzFX moved it: slide and
 * its acceleration, a jump after `pitchJumpTime`, all reset every `repeat`
 * seconds, and frequency modulation. A negative value is a phase-inverted
 * oscillator, which is what ZzFX did too.
 *
 * @param {object} voice from `fromZzfx`
 * @param {() => number} [random] for the frequency's randomness
 */
export function pitchCurve(voice, random = Math.random) {
  const duration = voiceDuration(voice);
  const n = points(duration);
  const dt = duration / (n - 1);
  const curve = new Float32Array(n);
  let base = voice.frequency * (1 - voice.randomness + 2 * voice.randomness * random());
  let f = base;
  let slide = voice.slide;
  let sinceJump = 0;
  let armed = true;
  let sinceRepeat = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    curve[i] = voice.modulation ? f * Math.cos(2 * Math.PI * voice.modulation * t) : f;
    f += slide * dt;
    slide += voice.deltaSlide * dt;
    sinceJump += dt;
    if (armed && voice.pitchJumpTime > 0 && sinceJump > voice.pitchJumpTime) {
      f += voice.pitchJump;
      base += voice.pitchJump;
      armed = false;
    }
    sinceRepeat += dt;
    if (voice.repeat > 0 && sinceRepeat >= voice.repeat) {
      f = base;
      slide = voice.slide;
      sinceRepeat = 0;
      if (!armed) { armed = true; sinceJump = 0; }
    }
  }
  return curve;
}

/**
 * The voice's loudness over its duration: attack to 1, decay to
 * `sustainVolume`, hold, release to 0, times the voice's own `volume` and any
 * tremolo (which, as in ZzFX, cycles once per `repeat`).
 *
 * @param {object} voice from `fromZzfx`
 */
export function gainCurve(voice) {
  const attack = Math.max(voice.attack, EDGE);
  const release = Math.max(voice.release, EDGE);
  const duration = voiceDuration(voice);
  const n = points(duration);
  const dt = duration / (n - 1);
  const curve = new Float32Array(n);
  const w = voice.sustainVolume;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    let env;
    if (t < attack) env = t / attack;
    else if (t < attack + voice.decay) env = 1 - ((t - attack) / voice.decay) * (1 - w);
    else if (t < attack + voice.decay + voice.sustain) env = w;
    else env = Math.max(0, (duration - t) / release) * w;
    const wobble = voice.repeat > 0 && voice.tremolo
      ? 1 - voice.tremolo + voice.tremolo * Math.sin(2 * Math.PI * t / voice.repeat)
      : 1;
    curve[i] = env * wobble * voice.volume;
  }
  curve[n - 1] = 0;
  return curve;
}

/** `sign(x) · |x|^k`: ZzFX's shape curve, as a wave shaper's table. */
export function shapeTable(k, size = 1024) {
  const table = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    table[i] = Math.sign(x) * Math.abs(x) ** k;
  }
  return table;
}

const noiseBuffers = new WeakMap();

function noiseBuffer(ctx) {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

function noiseThrough(ctx, pitch, start, duration, q) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = q;
  const nyquist = ctx.sampleRate / 2 - 1;
  band.frequency.setValueCurveAtTime(pitch.map((f) => Math.min(Math.max(Math.abs(f), 20), nyquist)), start, duration);
  src.connect(band);
  return { src, out: band };
}

/**
 * Plays a voice through `ctx`. Returns at once; the nodes disconnect themselves
 * when the sound, and its echo, have finished.
 *
 * @param {BaseAudioContext} ctx
 * @param {object} voice from `fromZzfx`
 * @param {{ destination?: AudioNode, gain?: number, when?: number, random?: () => number }} [options]
 *   `gain` is the overall loudness (master volume times level).
 * @returns {{ duration: number, stop(): void }}
 */
export function playVoice(ctx, voice, { destination = ctx.destination, gain = SOUND_VOLUME, when = ctx.currentTime, random = Math.random } = {}) {
  const duration = voiceDuration(voice);
  const pitch = pitchCurve(voice, random);
  const nodes = [];
  const sources = [];

  const env = ctx.createGain();
  env.gain.setValueCurveAtTime(gainCurve(voice), when, duration);
  nodes.push(env);

  let tone;
  if (voice.shape === 'noise') {
    const n = noiseThrough(ctx, pitch, when, duration, 0.8);
    sources.push(n.src);
    nodes.push(n.out);
    tone = n.out;
  } else {
    const osc = ctx.createOscillator();
    osc.type = voice.shape;
    osc.frequency.setValueCurveAtTime(pitch, when, duration);
    sources.push(osc);
    tone = osc;
  }
  if (voice.shapeCurve !== 1 && voice.shapeCurve > 0) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = shapeTable(voice.shapeCurve);
    tone.connect(shaper);
    nodes.push(shaper);
    tone = shaper;
  }
  tone.connect(env);
  if (voice.noise && voice.shape !== 'noise') {
    const n = noiseThrough(ctx, pitch, when, duration, 2);
    const mix = ctx.createGain();
    mix.gain.value = Math.min(Math.abs(voice.noise), 1) * 0.5;
    n.out.connect(mix).connect(env);
    sources.push(n.src);
    nodes.push(n.out, mix);
  }

  const out = ctx.createGain();
  out.gain.value = gain;
  nodes.push(out);
  if (voice.delay > 0) {
    // ZzFX's echo: half dry, half the delayed output, fed back.
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const feedback = ctx.createGain();
    const line = ctx.createDelay(voice.delay + 0.1);
    dry.gain.value = wet.gain.value = feedback.gain.value = 0.5;
    line.delayTime.value = voice.delay;
    env.connect(dry).connect(out);
    env.connect(line).connect(wet).connect(out);
    line.connect(feedback).connect(line);
    nodes.push(dry, wet, feedback, line);
  } else {
    env.connect(out);
  }
  out.connect(destination);

  const tail = voice.delay > 0 ? voice.delay * 8 : 0;
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    for (const node of [...sources, ...nodes]) node.disconnect();
  };
  for (const src of sources) {
    src.start(when);
    src.stop(when + duration);
  }
  sources[0].onended = () => (tail ? setTimeout(cleanup, tail * 1000) : cleanup());
  return {
    duration,
    stop() {
      for (const src of sources) { try { src.stop(); } catch { /* not started */ } }
      cleanup();
    }
  };
}
