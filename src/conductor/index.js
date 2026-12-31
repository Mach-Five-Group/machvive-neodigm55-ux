/**
 * The conductor: everything that is not a component.
 *
 * This subpath deliberately contains **no custom element and no reference to
 * HTMLElement**, so it imports cleanly in Node — a build step, a CI check or a
 * theme-builder script can generate a stylesheet or reason about the palette
 * with no DOM at all. Importing `./toast` evaluates `class extends HTMLElement`
 * at module load and would throw there. A test pins both halves of that.
 */
export {
  THEMES, THEME_NAMES, OPT_OUT, THEME_ATTR, PULSE_ATTR,
  INK_DARK, INK_LIGHT, contrast, inkFor, WCAG_AA, legibleFor, NEUTRALS, SCHEME_ATTR,
  themeCss, installTheme, resolveTheme, paletteReaches, resetPaletteWarning
} from './theme.js';

export {
  motionAllowed, setMotionAllowed, pause, play, onMotionChange, resetMotion
} from './motion.js';

export {
  robinTheme, pulseTheme, flashTitle, resetTitle
} from './choreography.js';

export { place, rectOf, SIDES, ALIGNS } from './anchor.js';

export { onExitIntent, EXIT_KEY } from './intent.js';

export { ICONS, ICON_NAMES, iconName, iconCss } from './icons.js';

export {
  shake, countTo, typeOn, typeOff, isTyping,
  SHAKE_KEYFRAMES, SHAKE_TIMING, COUNT_DEFAULTS, TYPE_DEFAULTS, TYPE_MODES
} from './effects.js';

export { notify } from './notify.js';

export {
  LEGIT_STATES, LEGIT_ROUTES, LEGIT_DEFAULTS,
  stateName, isState, routeToken, routePath, isRouteAllowed, landingRoute, inScope
} from './legit.js';

export {
  SOUND_PRESETS, SOUND_VOLUME, SOUND_LEVELS,
  fromZzfx, voiceDuration, pitchCurve, gainCurve, shapeTable, playVoice
} from './sound.js';

export { CUE_EVENT, cue } from './cue.js';

export {
  GATE_STATES, GATE_SEPARATOR, gateChecksum, makeGateKey, readGateKey, checkGateKey
} from './gate.js';
