import type { Voice } from '../../conductor/sound.js';

export type SoundLevel = 'quiet' | 'normal' | 'loud';

/**
 * Synthetic UI sound and haptics. While one is on the page, sound is on: it
 * wires `data-n55-wired4sound-click` and `data-n55-wired4sound-hover`.
 */
export class NeodigmWired4Sound extends HTMLElement {
  muted: boolean;
  /** Master volume. Default 0.022. */
  volume: number;
  /** A preset index (0–24), a ZzFX array or a voice. Returns whether it played. */
  sound(which: number | string | ArrayLike<number | undefined> | Partial<Voice>, options?: { level?: SoundLevel }): boolean;
  /** Vibrates where the device can. Returns whether it did. */
  vibrate(pattern?: number | number[]): boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    'neodigm-wired4sound': NeodigmWired4Sound;
  }
}
