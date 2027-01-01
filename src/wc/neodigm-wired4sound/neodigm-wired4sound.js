/**
 * `<neodigm-wired4sound>` — synthetic UI sound and haptics: the original's
 * Wired4Sound.
 *
 * ```html
 * <neodigm-wired4sound></neodigm-wired4sound>
 *
 * <button data-n55-wired4sound-click="13">Save</button>
 * <a href="/pricing" data-n55-wired4sound-hover="3">Pricing</a>
 * <button data-n55-wired4sound-click="vibrate">Buzz</button>
 * ```
 *
 * **While one is on the page, sound is on.** It wires the triggers above and
 * its methods play; take it off the page and every sound stops being made.
 * One is enough; any number are harmless. `muted` keeps it on the page but
 * silent (the original's `pause()`); `volume` is the master volume (default
 * 0.022, the original's `W4S_VOLUME`).
 *
 * Nothing plays until the visitor has clicked, tapped or pressed a key, as in
 * the original: browsers refuse audio before that anyway.
 *
 * What changed:
 *
 * - **Native Web Audio nodes**, not ZzFX rendering every sample on the main
 *   thread. The 25 sounds keep their indices and sound close, not identical.
 * - **`quiet` and `loud` change that one sound.** The original changed the
 *   page-wide volume for 128ms, so two quiet sounds in a row compounded and
 *   anything else playing in the window came out quiet too.
 * - **Hover plays once per entry.** The original fired again for every child
 *   the pointer crossed.
 * - **An unknown sound warns and plays nothing.** The original played sound 1.
 *
 * Components ask for their own sounds with a `neodigm-wired4sound-cue` event
 * (see `cue()` in the conductor): a toast as it shows, a SodaPop as it opens,
 * closes and shakes, a Poptart as it shakes. This element plays them; cancel the event to silence one.
 */
import { THEME_ATTR, OPT_OUT } from '../../conductor/theme.js';
import { SOUND_PRESETS, SOUND_VOLUME, SOUND_LEVELS, fromZzfx, playVoice } from '../../conductor/sound.js';
import { CUE_EVENT } from '../../conductor/cue.js';

const CLICK = 'data-n55-wired4sound-click';
const HOVER = 'data-n55-wired4sound-hover';
const VIBRATE = Object.freeze([8, 32, 48]);

/** The nearest element on the event's path carrying `attr`, across shadow roots. */
function triggerOf(ev, attr) {
  const el = ev.composedPath?.().find((n) => n?.nodeType === 1 && n.hasAttribute(attr)) ??
    ev.target?.closest?.(`[${attr}]`);
  return el && el.getAttribute(THEME_ATTR) !== OPT_OUT ? el : null;
}

/** Each document's connected elements, its listeners and its one AudioContext. */
const pages = new Map();

function page(doc) {
  return pages.get(doc);
}

/** Whether the visitor has interacted with the page, which browsers require for audio. */
function activated(entry) {
  const ua = entry.doc.defaultView?.navigator?.userActivation;
  return ua ? ua.hasBeenActive : entry.gestured;
}

/** The first connected element that is not muted, which plays for the page. */
function playerOf(entry) {
  return [...entry.elements].find((el) => !el.muted) ?? null;
}

function play(trigger, attr, entry) {
  const value = trigger.getAttribute(attr).trim();
  const player = playerOf(entry);
  if (!player) return;
  if (value === 'vibrate') player.vibrate();
  else player.sound(value);
}

function wire(doc, el) {
  let entry = page(doc);
  if (entry) { entry.elements.add(el); return; }
  entry = { doc, elements: new Set([el]), ctx: null, gestured: false, warned: new Set() };
  const onGesture = () => {
    entry.gestured = true;
    if (entry.ctx?.state === 'suspended') entry.ctx.resume().catch(() => {});
  };
  const onClick = (ev) => {
    const trigger = triggerOf(ev, CLICK);
    if (trigger) play(trigger, CLICK, entry);
  };
  const onHover = (ev) => {
    const trigger = triggerOf(ev, HOVER);
    // mouseover repeats for every child crossed; only entering the trigger counts.
    if (!trigger || (ev.relatedTarget && trigger.contains(ev.relatedTarget))) return;
    play(trigger, HOVER, entry);
  };
  // A component's cue. Heard on the window, the end of the bubble path, so a
  // listener anywhere on the page can cancel it first.
  const onCue = (ev) => {
    const player = playerOf(entry);
    if (ev.defaultPrevented || !player || ev.target?.getAttribute?.(THEME_ATTR) === OPT_OUT) return;
    const { sound, level, vibrate } = ev.detail ?? {};
    if (sound !== undefined && sound !== null) player.sound(sound, { level });
    if (vibrate !== undefined) player.vibrate(vibrate);
  };
  const win = doc.defaultView;
  doc.addEventListener('pointerdown', onGesture, true);
  doc.addEventListener('keydown', onGesture, true);
  doc.addEventListener('click', onClick);
  doc.addEventListener('mouseover', onHover);
  win?.addEventListener(CUE_EVENT, onCue);
  entry.off = () => {
    win?.removeEventListener(CUE_EVENT, onCue);
    doc.removeEventListener('pointerdown', onGesture, true);
    doc.removeEventListener('keydown', onGesture, true);
    doc.removeEventListener('click', onClick);
    doc.removeEventListener('mouseover', onHover);
    entry.ctx?.close?.().catch?.(() => {});
  };
  pages.set(doc, entry);
}

function unwire(doc, el) {
  const entry = page(doc);
  if (!entry) return;
  entry.elements.delete(el);
  if (entry.elements.size) return;
  entry.off();
  pages.delete(doc);
}

/** The page's AudioContext, made on first use and woken if the browser suspended it. */
function contextFor(entry) {
  if (!entry.ctx) {
    const win = entry.doc.defaultView;
    const Context = win?.AudioContext ?? win?.webkitAudioContext;
    if (typeof Context !== 'function') return null;
    entry.ctx = new Context();
  }
  if (entry.ctx.state === 'suspended') entry.ctx.resume().catch(() => {});
  return entry.ctx;
}

/** A preset index (number or digits), a ZzFX array, or a voice object, as a voice. */
function voiceOf(which) {
  if (Array.isArray(which)) return fromZzfx(which);
  if (which && typeof which === 'object') return { ...fromZzfx([]), ...which };
  const index = typeof which === 'number' ? which : /^\d+$/.test(String(which).trim()) ? Number(which) : NaN;
  return SOUND_PRESETS[index] ? fromZzfx(SOUND_PRESETS[index]) : null;
}

function levelOf(level) {
  const key = String(level ?? 'normal').toLowerCase();
  return SOUND_LEVELS[key === 'quite' ? 'quiet' : key] ?? 1;
}

export class NeodigmWired4Sound extends HTMLElement {
  #doc = null;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    if (!this.shadowRoot.firstChild) {
      this.shadowRoot.innerHTML = '<style>:host { display: none; }</style>';
    }
    this.#doc = this.ownerDocument;
    wire(this.#doc, this);
  }

  disconnectedCallback() {
    if (this.#doc) unwire(this.#doc, this);
    this.#doc = null;
  }

  /** Silent while set, though still on the page. */
  get muted() { return this.hasAttribute('muted'); }
  set muted(on) { this.toggleAttribute('muted', Boolean(on)); }

  /** Master volume. Default 0.022, the original's `W4S_VOLUME`. */
  get volume() {
    const v = Number(this.getAttribute('volume'));
    return this.hasAttribute('volume') && Number.isFinite(v) && v >= 0 ? v : SOUND_VOLUME;
  }
  set volume(v) { this.setAttribute('volume', String(v)); }

  /**
   * Plays a sound: a preset index (0–24), a ZzFX parameter array, or a voice
   * object. `level` is `quiet`, `normal` or `loud`, for this sound only.
   *
   * @returns {boolean} whether it played
   */
  sound(which, { level = 'normal' } = {}) {
    const entry = this.#doc && page(this.#doc);
    if (!entry || this.muted || !activated(entry)) return false;
    const voice = voiceOf(which);
    if (!voice) {
      const key = String(which);
      if (!entry.warned.has(key)) {
        entry.warned.add(key);
        console.warn(`neodigm-wired4sound: no sound "${key}"; use 0 to ${SOUND_PRESETS.length - 1}, a ZzFX array or a voice`);
      }
      return false;
    }
    const ctx = contextFor(entry);
    if (!ctx) return false;
    playVoice(ctx, voice, { gain: this.volume * levelOf(level) });
    return true;
  }

  /**
   * Vibrates the device, where it can (in practice, Android).
   *
   * @param {number | number[]} [pattern] ms on, off, on…
   * @returns {boolean} whether it vibrated
   */
  vibrate(pattern = VIBRATE) {
    const entry = this.#doc && page(this.#doc);
    const nav = this.#doc?.defaultView?.navigator;
    if (!entry || this.muted || !activated(entry) || typeof nav?.vibrate !== 'function') return false;
    return nav.vibrate(pattern);
  }
}

if (!customElements.get('neodigm-wired4sound')) {
  customElements.define('neodigm-wired4sound', NeodigmWired4Sound);
}
