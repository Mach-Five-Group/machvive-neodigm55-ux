/** The event a cue dispatches, and `<neodigm-wired4sound>` listens for. */
export declare const CUE_EVENT: 'neodigm-wired4sound-cue';

export interface CueDetail {
  sound: number | string | number[] | object;
  level: 'quiet' | 'normal' | 'loud';
  vibrate?: number | number[];
}

/**
 * Asks for a sound, and optionally a vibration, on behalf of `el`, by
 * dispatching a bubbling, composed, cancelable `neodigm-wired4sound-cue`.
 * @returns false if a listener cancelled it
 */
export declare function cue(
  el: EventTarget,
  sound: CueDetail['sound'],
  options?: { level?: CueDetail['level']; vibrate?: number | number[] }
): boolean;
