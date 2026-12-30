export type SoundShape = 'sine' | 'triangle' | 'sawtooth' | 'square' | 'noise';

/** A sound, in seconds and hertz. `fromZzfx` makes one from a ZzFX array. */
export interface Voice {
  shape: SoundShape;
  volume: number;
  frequency: number;
  randomness: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  sustainVolume: number;
  /** Hz per second. */
  slide: number;
  /** Hz per second, per second. */
  deltaSlide: number;
  pitchJump: number;
  pitchJumpTime: number;
  repeat: number;
  modulation: number;
  noise: number;
  delay: number;
  shapeCurve: number;
  tremolo: number;
}

/** The original's 25 sounds, as ZzFX parameter arrays, addressed by index. */
export declare const SOUND_PRESETS: readonly (readonly (number | undefined)[])[];
/** The original's master volume, `W4S_VOLUME`: 0.022. */
export declare const SOUND_VOLUME: number;
export declare const SOUND_LEVELS: Readonly<{ quiet: number; normal: number; loud: number }>;

export declare function fromZzfx(params: ArrayLike<number | undefined>): Voice;
export declare function voiceDuration(voice: Voice): number;
export declare function pitchCurve(voice: Voice, random?: () => number): Float32Array;
export declare function gainCurve(voice: Voice): Float32Array;
export declare function shapeTable(k: number, size?: number): Float32Array;
export declare function playVoice(
  ctx: BaseAudioContext,
  voice: Voice,
  options?: { destination?: AudioNode; gain?: number; when?: number; random?: () => number }
): { duration: number; stop(): void };
