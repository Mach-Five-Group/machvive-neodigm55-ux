/**
 * Sound cues: how a component asks for a sound without depending on one.
 *
 * A component calls `cue(this, 7, …)` when something happens to it. That
 * dispatches `neodigm-wired4sound-cue` from the component — bubbling, composed
 * and cancelable — and `<neodigm-wired4sound>` plays it if one is on the page.
 * With none on the page nothing listens, so nothing plays: the rule that sound
 * is on while that element is present holds for components too.
 *
 * The event is the page's lever. `preventDefault()` silences a cue, and a
 * listener can do that and play something else from `e.detail` instead.
 *
 * Headless like the rest of the conductor: it touches the DOM only when called.
 */

/** The event a cue dispatches, and `<neodigm-wired4sound>` listens for. */
export const CUE_EVENT = 'neodigm-wired4sound-cue';

/**
 * Asks for a sound, and optionally a vibration, on behalf of `el`.
 *
 * @param {EventTarget} el the component the cue is about; the event starts here
 * @param {number | string | number[] | object} sound what `sound()` accepts
 * @param {{ level?: 'quiet'|'normal'|'loud', vibrate?: number | number[] }} [options]
 * @returns {boolean} false if a listener cancelled it
 */
export function cue(el, sound, { level = 'normal', vibrate } = {}) {
  const Event = el?.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
  if (typeof el?.dispatchEvent !== 'function' || typeof Event !== 'function') return false;
  const detail = { sound, level };
  if (vibrate !== undefined) detail.vibrate = vibrate;
  return el.dispatchEvent(new Event(CUE_EVENT, {
    bubbles: true, composed: true, cancelable: true, detail
  }));
}
