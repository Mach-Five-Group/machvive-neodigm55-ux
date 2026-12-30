/**
 * A recording AudioContext for tests: jsdom has no Web Audio. Each node notes
 * its kind, what it connects to, and every curve and value set on its params.
 */
class Param {
  constructor() { this.value = 0; this.curves = []; }
  setValueCurveAtTime(curve, start, duration) { this.curves.push({ curve: Float32Array.from(curve), start, duration }); }
}

class Node {
  constructor(ctx, kind) {
    this.ctx = ctx;
    this.kind = kind;
    this.to = [];
    this.disconnected = false;
    ctx.nodes.push(this);
  }
  connect(target) { this.to.push(target); return target; }
  disconnect() { this.disconnected = true; }
}

class Source extends Node {
  constructor(ctx, kind) { super(ctx, kind); this.started = null; this.stopped = null; this.onended = null; }
  start(t) { this.started = t; }
  stop(t) { if (this.started === null) throw new Error('not started'); this.stopped = t ?? this.ctx.currentTime; }
}

export class FakeAudioContext {
  static made = [];
  constructor() {
    this.nodes = [];
    this.currentTime = 1;
    this.sampleRate = 44100;
    this.state = 'running';
    this.closed = false;
    this.resumed = 0;
    this.destination = { kind: 'destination' };
    FakeAudioContext.made.push(this);
  }
  createGain() { const n = new Node(this, 'gain'); n.gain = new Param(); n.gain.value = 1; return n; }
  createOscillator() { const n = new Source(this, 'oscillator'); n.type = 'sine'; n.frequency = new Param(); return n; }
  createBufferSource() { const n = new Source(this, 'buffer'); n.loop = false; return n; }
  createBiquadFilter() { const n = new Node(this, 'biquad'); n.type = 'lowpass'; n.frequency = new Param(); n.Q = new Param(); return n; }
  createWaveShaper() { const n = new Node(this, 'shaper'); n.curve = null; return n; }
  createDelay(max) { const n = new Node(this, 'delay'); n.max = max; n.delayTime = new Param(); return n; }
  createBuffer(channels, length) {
    const data = new Float32Array(length);
    return { length, getChannelData: () => data };
  }
  resume() { this.resumed += 1; this.state = 'running'; return Promise.resolve(); }
  close() { this.closed = true; this.state = 'closed'; return Promise.resolve(); }
  of(kind) { return this.nodes.filter((n) => n.kind === kind); }
}
