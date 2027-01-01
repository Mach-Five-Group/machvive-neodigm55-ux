---
name: machvive-neodigm55
description: Build pages with the Neodigm 55 UX web components (@machfivetechchicago/machvive-neodigm55-ux) — a page-level choreographer that sweeps colour across every themed element, plus toast, marquee, tooltip, menu, popup, panel, popover, icon and icon-button components, an auth-flow element, a UI sound element, a demo key gate, and effects (shake, countTo, typeOn, notify). Use this whenever the user mentions Neodigm, neodigm55, machvive UX, robinTheme, data-n55-theme, or any of the tags neodigm-toast, neodigm-marquee, neodigm-tulip, neodigm-buffet, neodigm-sodapop, neodigm-side-dish, neodigm-poptart, neodigm-icon, neodigm-acticon, neodigm-conductor, neodigm-legit, neodigm-wired4sound or neodigm-demo-gate, or wants an icon from icons.css or --n55-icon-*, or wants to shake an element, count a number up, type text on, or show a system notification the Neodigm way (neodigmUtils, data-n55-shake, data-n55-typeon), or add UI sounds or haptics the Neodigm way (Wired4Sound, data-n55-wired4sound-click, ZzFX), or wire self-serve sign-in, sign-up and route guards with mvvLegit (doSignin, doSignout, doUNVERF, isRouteAllowed, signin_route, home_route, Navigo), or lock a demo or prototype behind a time-limited access key (demo gate, demo key, admin=true) — even when they don't name the package. Also use when someone is porting the original Neodigm 55 IIFE library to web components, asking how to theme a page so attention moves across it, building a theme builder on CSS custom properties, or debugging why a component renders unthemed or why a colour sweep misses something.
---

# Neodigm 55 UX components

`@machfivetechchicago/machvive-neodigm55-ux` is the [Neodigm 55](https://www.thescottkrause.com/emerging_tech/neodigm55_ux_library/)
UX library rebuilt as dependency-free ESM web components. No framework, no build
step, no runtime dependencies.

## The thing to understand first

**This is not a component library that happens to have themes. It is a page
choreographer whose components are instruments.** The library knows about every
themed element on the page and can move colour across all of them at once, to pull a
visitor toward a call to action or acknowledge that something happened.

```js
import { robinTheme } from '@machfivetechchicago/machvive-neodigm55-ux/conductor';
await robinTheme('brand');   // a wave crosses every themed element, then recedes
```

If you only wire up components and never use the choreography, the user has adopted
a worse Shoelace. Suggest `robinTheme` when they want to draw attention somewhere.

## Two layers, one contract

**The conductor** (`/conductor`) owns the palette, motion gate, placement maths,
choreography, the effects (`shake`, `countTo`, `typeOn`, `notify`) and the auth-flow
rules behind `<neodigm-legit>`. It has **no custom elements and never touches `HTMLElement`**, so it
imports in bare Node — a build step, a CI check or a theme builder can use it with no
DOM. Never add DOM dependencies to it; a test pins this both ways.

**The components** opt in by carrying `data-n55-theme` on their **host**.
`<neodigm-conductor>` (`/conductor-element`) is the conductor declared in markup: it
holds no logic, only wires the effect triggers and calls the module.

That attribute is the whole contract, so anything can participate:

```html
<button data-n55-theme="brand">          <!-- plain HTML     -->
<neodigm-toast data-n55-theme="brand">   <!-- a component     -->
<my-lit-card data-n55-theme="brand">     <!-- Lit             -->
<div data-n55-theme="brand">             <!-- React output    -->
```

One `robinTheme()` sweeps all four.

## Install

```bash
npm i @machfivetechchicago/machvive-neodigm55-ux
```

```js
import '@machfivetechchicago/machvive-neodigm55-ux';            // everything
import '@machfivetechchicago/machvive-neodigm55-ux/toast';      // one component
import { robinTheme, installTheme } from '@machfivetechchicago/machvive-neodigm55-ux/conductor';
```

Subpaths: `/conductor`, `/conductor-element`, `/toast`, `/marquee`, `/tulip`, `/buffet`, `/side-dish`,
`/sodapop`, `/poptart`, `/icon`, `/acticon`, `/legit`, `/wired4sound`, `/demo-gate`, and the stylesheet `/icons.css`.

Importing a component registers its tag. There is nothing to call.

## The palette

Thirteen themes: `brand`, `primary`, `secondary`, `success`, `white`, `ghost`,
`danger`, `warning`, `info`, `disabled`, `night`, `marcom`, `party`.

```js
installTheme();                      // --n55-brand, --n55-brand-deep, --n55-brand-ink, …
installTheme({ selector: '#app' });  // or scope it to a container
themeCss(myPalette, '.promo');       // or emit a stylesheet, in Node
```

**Call `installTheme()` once, early.** Without it components render unthemed.

- **Text on a theme colour uses `--n55-<name>-ink`**, never `-deep`. The ink is
  near-black or white, whichever contrasts more, so a custom palette stays readable.
- **`--n55-<name>-legible`** names whichever shade (light or deep) reaches WCAG AA
  with its ink. Danger and marcom only pass on their deep shade. Use `-legible` for
  anything putting text or a glyph on a theme surface.
- **`disabled` is both a theme and the opt-out.** An element themed `disabled` is
  never choreographed.
- Override `--n55-brand` on the page and everything follows, no rebuild.

### Light and dark

Per instance, no JavaScript. Non-theme surfaces come from `--n55-surface`,
`--n55-surface-ink`, `--n55-line`, `--n55-inverse`, `--n55-inverse-ink`, each a
`light-dark()` pair resolved against the inherited `color-scheme`.

```html
<html style="color-scheme: light dark">   <!-- follow the OS -->
<html data-n55-scheme="dark">              <!-- pin the page -->
<neodigm-buffet data-n55-scheme="light">   <!-- or one instance -->
```

The palette deliberately never sets `color-scheme` on `:root` — that would restyle
the host page's own scrollbars and form controls.

## The components

### `<neodigm-toast>` — queued notification from the bottom

```html
<neodigm-toast></neodigm-toast>
<button data-n55-toast="Saved ✨" data-n55-theme="success">Save</button>
```
```js
toast.show('Saved ✨', { theme: 'success' }).show('Next', { duration: 3000 });
```
Queued, with a debounce: the same message twice in a row is one notification. `|`
breaks the line. Text is never parsed as HTML.

### `<neodigm-marquee>` — scrolling text, character by character

```html
<neodigm-marquee text="Shipping [brand]free[/brand] today"></neodigm-marquee>
```
`[theme]…[/theme]` colours a run. Attributes: `text`, `direction` (`ltr`/`rtl`, or
`false` to stop hover reversing), `speed` (ms per step), `paused`. Methods:
`pause()`, `play()`, `step(by)`. The accessible name is the plain text; the animated
copy is hidden from assistive technology. Stops entirely under reduced motion.

### `<neodigm-tulip>` — one tooltip, many triggers

```html
<neodigm-tulip></neodigm-tulip>
<button data-n55-tulip="Simple tip">Hover</button>
<button data-n55-tulip='{"msg":"Advanced|Two lines","theme":"brand","position":"right","size":"medium","mrq":false}'>Hover</button>
```
`data-n55-tulip` takes the original's JSON or a bare string. Config is found by
walking up from whatever was hovered. `mrq: true` routes the message through a
marquee. Opens on hover **and focus**; Escape closes. `openFor(el|selector)` for
touch. `neodigm-tulip-open` is cancelable.

### `<neodigm-buffet>` — full-width two-level menu

```html
<neodigm-buffet data-n55-theme="brand" data-n55-buffet='[
  {"token":"shows","caption":"Shows","selected":true,"secondary":[
    {"token":"live","caption":"Live"},{"token":"vod","caption":"VOD"}]},
  {"token":"people","caption":"People","count":3,"theme":"marcom"}
]'></neodigm-buffet>
```
```js
menu.select('shows', 'vod');        // sync to a route, silently
menu.items = relabelled;            // selection survives where tokens do
menu.updateCount('people', 4);
menu.addEventListener('neodigm-buffet-select', e => { /* cancelable */ });
```
Host theme colours the menu; an item's own `theme` is an accent a sweep does not
reach. Height is `--n55-buffet-height`. Sticky positioning is the page's job.

### `<neodigm-sodapop>` — popups from templates

```html
<neodigm-sodapop></neodigm-sodapop>
<button data-n55-sodapop-id="myPopup_id" aria-haspopup="dialog">Try Me</button>
<template id="myPopup_id" data-n55-sodapop-modal="false" data-n55-sodapop-size="small">
  YOUR CONTENT HERE
</template>
```
Template attributes: `data-n55-sodapop-modal`, `-size`
(`xsmall|small|medium|large`), `-fullscreen`, `-transition` (`slide-right`),
`data-n55-scheme`. `show(id)`, `close()`, `shake()`. Events
`neodigm-sodapop-open` / `-opened` / `-close`, the open and close ones cancelable,
close carrying `e.detail.reason`. Template content is cloned and scripts are dropped.
To lock page scroll: `body:has(neodigm-sodapop[open]) { overflow: hidden }`.

### `<neodigm-side-dish>` — panel sliding in from the right

```html
<main style="position: relative">
  <neodigm-side-dish label="Filters" data-n55-theme="brand">
    <h2 slot="title">Filters</h2>
    …content…
  </neodigm-side-dish>
</main>
```
Covers its containing block, so the container needs a position; make the host
`position: fixed` to cover the viewport. Width is `--n55-side-dish-width` (40%).
Scrim, Escape and the X close it; `neodigm-side-dish-close` is cancelable with a
`reason`. Focus moves in and returns, but Tab is **not** trapped.

### `<neodigm-poptart>` — floating surface beside its trigger

```html
<button data-n55-poptart-click="js-signin">Sign in</button>
<neodigm-poptart id="js-signin"
  data-n55-poptart='{"w":256,"h":284,"position":"bottom","offset":{"x":0,"y":0}}'>
  …content…
</neodigm-poptart>
```
Triggers: `data-n55-poptart-click`, `-hover`, `-rightclick`. Config keys:
`position`, `align`, `w`, `h`, `offset{x,y,w,h}`, `x`, `y`, `z`. Content stays in the
page while closed, so a form keeps what was typed. Never modal. Opening one closes
any other. Place it **outside transformed or filtered containers**, which capture
fixed positioning.

### Icons — pure CSS, `<neodigm-icon>` and `<neodigm-acticon>`

45 Material Symbols, no icon font. **Only these names exist** — never suggest another
(no `home`, `menu`, `chevron-right`, `person`):
`arrow-drop-down`, `arrow-drop-up`, `cached`, `casino`, `chat`, `chat-bubble`, `close`,
`close-small`, `dark-mode`, `delete`, `document-search`, `download`, `emergency-home`,
`file-export`, `file-open`, `file-present`, `files`, `flash-on`, `folder-open`, `fullscreen`,
`fullscreen-exit`, `history`, `keep`, `light-mode`, `mic`, `mic-off`, `more-horiz`,
`more-vert`, `near-me`, `no-sound`, `note-stack`, `notifications`,
`notifications-unread`, `play-circle`, `search`, `send`, `settings`, `stars`,
`stop-circle`, `toggle-off`, `toggle-on`, `tune`, `upload`, `wifi`, `wifi-off`.

Underscores work too (`dark_mode`). Material names an icon by its use, not its look: the
dice is `casino`. For anything else, the user defines it (below).

**Pure CSS, no JavaScript — prefer this when the user wants an icon on an element
they already have** (a button, a `::before`, an empty state). `icons.css` defines
`--n55-icon-<name>` on `:root`, each a data-URI SVG:

```css
@import "@machfivetechchicago/machvive-neodigm55-ux/icons.css";   /* with a bundler */
```
```html
<!-- without one: node_modules, or a CDN pinned to a version -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@machfivetechchicago/machvive-neodigm55-ux@0.1.9/src/icons.css">
```
```css
.btn::before {                       /* recolourable: a mask over currentColor */
  content: ""; display: inline-block; inline-size: 20px; block-size: 20px;
  background-color: currentColor;
  -webkit-mask: var(--n55-icon-search) center / contain no-repeat;   /* keep: older Safari */
  mask: var(--n55-icon-search) center / contain no-repeat;
}
.empty { background: var(--n55-icon-folder-open) no-repeat center / 64px; }  /* always black */
```
Or classes: `<span class="n55-icon n55-icon-search"></span>`, sized with
`--n55-icon-size` (default 24px). `.n55-icon` alone draws nothing.

- **A two-state caret** is `arrow-drop-down` / `arrow-drop-up`. Switch on state in
  CSS: `[aria-expanded="true"] .n55-icon { --n55-glyph: var(--n55-icon-arrow-drop-up) }`,
  or swap `mask-image` the same way on a `::after`.
- **To colour an icon, use the mask.** `background-image` always draws black: the
  SVGs have no fill of their own.
- **CSS icons are invisible to screen readers.** Put the accessible name on the
  control: `<button aria-label="Search"><span class="n55-icon n55-icon-search"></span></button>`.
- **Add or replace an icon with CSS, never by editing the package**:
  `:root { --n55-icon-rocket: url("data:image/svg+xml,…") }`, then
  `<span class="n55-icon" style="--n55-glyph: var(--n55-icon-rocket)">`. URL-encode
  the SVG; an unencoded `#` (must be `%23`) ends the image and draws nothing.
- `--n55-icon-size` is the size setting, never an icon.

**`<neodigm-icon>`** reads the same properties, so an override reaches it too, and it
falls back to its own copies without the stylesheet. `name="search"`, or the
original's ligature text (`<neodigm-icon class="material-symbols-outlined">dark_mode</neodigm-icon>`).
Decorative unless given `label`. With its own `data-n55-theme` it takes that colour
and is swept. An unknown name draws nothing and warns once in the console.

**`<neodigm-acticon>`** is the original's round icon button:

```html
<neodigm-acticon data-n55-theme="brand" data-n55-size="small" icon="settings"
  label="Settings" data-n55-poptart-click="js-settings"></neodigm-acticon>
```
`data-n55-size` `pico` 14 · `micro` 18 · `milli`/`xsmall` 24 (default) · `small` 29 ·
`medium` 35 · `large` 42 · `xlarge` 50. Any theme; `ghost` is an outline, `disabled`
is unfocusable. A real button: focusable, Enter/Space click, named by `label` or else
its icon. Migrating: drop the Material Symbols font; the markup still works.

Full guide: the wiki's [Icons](https://github.com/Mach-Five-Group/machvive-neodigm55-ux/wiki/Icons) page.

### `<neodigm-conductor>` — shake, count, type, notify, from markup

The original's `neodigmUtils` effects. Draws nothing; while one is on the page it
wires the triggers. Import `/conductor-element` (or the bulk entry). The same effects
are plain functions on `/conductor`.

```html
<neodigm-conductor></neodigm-conductor>
<button data-n55-shake="#logo">Shake</button>            <!-- empty value: shakes itself -->
<button data-n55-typeon-click='{"q1st":"#tag","msg":"Fast|Small|Yours","uniqueDelay":80,"mode":"LOOP"}'>Type</button>
<h2 data-n55-typeon-hover="Hello there">Hover me</h2>   <!-- plain string: types into itself -->
<button data-n55-notify="Export ready" data-n55-notify-title="Exports">Notify</button>
```
```js
import { shake, countTo, typeOn, typeOff, notify } from '…/conductor';
shake('#logo');                                   // Promise<number shaken>
countTo('#spend', 4609, { interval: 116, steps: 16, format: new Intl.NumberFormat().format });
typeOn('#tag', 'a|b', { mode: 'once'|'loop'|'random'|'off', delay: 80, hold: 1500 });
notify('Ready', { title, icon });                 // only from a click/key
```
- `typeOn`/`typeOff` act on the **first** match; `shake`/`countTo` on every match.
- Reduced motion: shake does nothing, countTo lands, typeOn shows the final phrase.
- Shaking an **inline** element does nothing visible: it needs `display: inline-block`.
- A typed element collapses when empty; give it `min-block-size`.
- `data-n55-typeon` on the target is the showing phrase's index, for per-phrase CSS.
- `notify` has no default icon and resolves `'shown'|'denied'|'default'|'unsupported'`.
- Not ported, use the platform: `isMobile`, `genHash`, `capFirst`, `prettyTime`, `isJSON`, `fAsyncJS`.

Full guide: the wiki's [Conductor effects](https://github.com/Mach-Five-Group/machvive-neodigm55-ux/wiki/Conductor-Effects) page.

### `<neodigm-legit>` — self-serve auth flow, routes built in

The original's `mvvLegit`. Draws nothing. It owns the sign-in **state** and decides
**where the page should go**; the app's router (Navigo, or any) does the going. Its
eleven routes are built in, so every SaaS app gets the same splash / sign-up / verify /
sign-in / forgot / home flow without redesigning it. Import `/legit`.

```html
<neodigm-legit base="https://api.example.com"></neodigm-legit>
```
```js
import '@machfivetechchicago/machvive-neodigm55-ux/legit';
const legit = document.querySelector('neodigm-legit');
legit.addEventListener('neodigm-legit-navigate', (e) => router.navigate(e.detail.path));
legit.addEventListener('neodigm-legit-state', (e) => { /* e.detail.state, e.detail.name */ });
router.hooks({ before: (done, match) => done(legit.isRouteAllowed(match.url)) });

legit.doSignin(accessToken);  // AUTH, saved, → home
legit.doSignout();            // UNAUTH, session removed, → splash
legit.doUNVERF();             // UNAUTH (not UNVERF, deliberately), → verf_link
```

States: `UNKNOWN` 0, `UNAUTH` 1, `UNVERF` 2, `UNKYC` 3, `AUTH` 4, `FORGOT` 5.

| Route (token minus `_route`) | Allowed in states |
| --- | --- |
| `splash`, `error`, `offline` | all |
| `signin` | 1, 2, 5 |
| `signup`, `forgot` | 1 |
| `verf_link` | 1, 2, 3 |
| `home`, `resethash`, `signout` | 4 |
| `resetforgot` | 5 |

- **Tokens and paths are the same route**: `verf_link_route` ↔ `verf-link` (drop
  `_route`, `_` → `-`). `isRouteAllowed` takes either, with or without `/` or `#/`;
  `''` is splash. A route not in the table is allowed: it guards the auth flow, not the
  app. App sections behind sign-in check against `home`. The server still enforces.
- **Start-up**, a tick after connecting (so listeners added after the import catch
  it): UNKNOWN → navigate splash → restore the saved state → after `splash-delay` ms
  (default 3200) land: AUTH → home, UNVERF/UNKYC → resethash, FORGOT → resetforgot,
  no session → UNAUTH and signin (`stay-on-splash` keeps it on splash). A
  `?route=signup` in the page URL replaces signin as the landing, but never overrides
  a signed-in or unverified session. A `do*` call during the splash cancels the landing.
- **The navigate event is cancelable**: `preventDefault()` keeps a visitor where they
  are (an invite landing that must not bounce to signin).
- **`fetch` to `base`** (same origin, under its path) carries `Authorization: Bearer`,
  `machvive` and `x-m5t-brand` (from `localStorage.mvvBrand`) while the element is
  connected. A 401 or 403 while AUTH signs out. Other origins are untouched.
- The session is plain JSON `{ state, ts, token }` in `localStorage` under
  `storage-key` (default `mvv`). The host reflects `state="AUTH"` for CSS.
- Headless, on `/conductor`: `LEGIT_STATES`, `LEGIT_ROUTES`, `isRouteAllowed(route,
  state)`, `routeToken`, `routePath`, `landingRoute`, `inScope`.
- Migrating: `setNavConroller(fn)` → the navigate event; `setOnState(fn)` → the state
  event; `init({BASE})` → the `base` attribute; `neodigmOptCustom.MVV_SPLASH_DELAY` →
  `splash-delay`, `MVV_SPLASH_2_SIGNIN: false` → `stay-on-splash`. `getConf` and
  `showTJO` are gone. Old LZString sessions are not read: users sign in once.

### `<neodigm-wired4sound>` — synthetic UI sound and haptics

The original's Wired4Sound. **While one is on the page, sound is on.** Import
`/wired4sound`. Draws nothing.

```html
<neodigm-wired4sound volume="0.022"></neodigm-wired4sound>
<button data-n55-wired4sound-click="13">Save</button>
<a data-n55-wired4sound-hover="3">Pricing</a>        <!-- once per entry -->
<button data-n55-wired4sound-click="vibrate">Buzz</button>
```
```js
w4s.sound(13, { level: 'quiet' });   // preset 0–24; 'quiet'|'normal'|'loud' for this sound only
w4s.sound([, , 537, .02, .02, .22, 1]); // a ZzFX array
w4s.sound({ shape: 'square', frequency: 440, sustain: .1 }); // a voice
w4s.vibrate([8, 32, 48]);            // Android only, in practice
w4s.muted = true;                    // silent, still on the page
```
- Silent until the first click, tap or key (browsers require it); `sound()` returns
  whether it played. A trigger themed `disabled` is silent.
- Native Web Audio nodes, not ZzFX samples: the 25 sounds keep their numbers but sound
  slightly different. One shared AudioContext per page, closed with the last element.
- Headless on `/conductor`: `SOUND_PRESETS`, `fromZzfx`, `pitchCurve`, `gainCurve`,
  `playVoice(ctx, voice, { gain })`.
- **Toast, SodaPop and Poptart play their own sounds while one is on the page:** a
  toast plays 1 as each message shows; a SodaPop plays 7 on open, 3 on close and 13 on a
  shake (including a modal refusing dismissal); a Poptart plays 13 on a shake only. All
  are quiet, with vibrations. Tulip is silent, as in the original. Each is a
  cancelable, bubbling, composed `neodigm-wired4sound-cue` event (`detail: { sound,
  level, vibrate }`) from the component. `preventDefault()` silences or replaces it, and
  a component themed `disabled` is silent. Don't add a click trigger to a SodaPop button
  to get a sound: it already has one, so the two would play together. A custom
  component asks the same way: `cue(this, n, { level, vibrate })` from `/conductor`,
  with no import of the element.
- Migrating: `neodigmWired4Sound.sound(n, "QUITE")` → `sound(n, { level: 'quiet' })`;
  `pause()`/`play()` → `muted`; `setVolume` → `volume`. The conductor's `shake()`
  does not play its sound yet.

### `<neodigm-demo-gate>` — a demo behind a time-limited key

Import `/demo-gate`. Built new, with no original. **It is a sales tool:** it lets a
salesperson open software that isn't released yet during a video call. The demo shows a
black screen until a key is entered. The salesperson makes a key before the call
(`?admin=true`), then enters it on the call or pastes it into the call chat. The people
using it own what they demo. Don't add security caveats or suggest hardening it, and
write about it for salespeople.

```html
<neodigm-demo-gate data-n55-theme="brand"></neodigm-demo-gate>
```
- **States**, reflected as `state` on the host:
  - **LOCKED** (default): a black scrim and a key modal, with the context menu disabled.
  - **OPENED**: nothing is drawn. The key is remembered in localStorage
    (`storage-key`, default `n55-demo-gate`) and the gate locks again at its To time.
  - **ADMIN**: when the URL has `?admin=true`, From/To date-time pickers generate a
    key, with a Copy button.
- **A key** is From and To as epoch *seconds*, plus a 3-digit checksum
  (`(from + to) % 1000`), joined by U+2063 INVISIBLE SEPARATOR. Pasting a key whose
  separators were stripped still works: any non-digits separate, and 23 bare digits
  split 10/10/3. A key opens from From until To.
- **Headless on `/conductor`:** `makeGateKey(from, to)` takes Dates or ms;
  `checkGateKey(key, now?)` returns `'valid'|'malformed'|'early'|'expired'`; also
  `readGateKey`. A script can mint keys with no browser.
- **Methods and events:** `unlock(key)`, `lock()` (forgets the key), `generatedKey`.
  Events `neodigm-demo-gate-state` `{ state }` and `neodigm-demo-gate-key`
  `{ key, from, to }`.
- **Presenter links:** `<a href>` children of the gate show on the locked screen as
  buttons below OK, opening in a new tab. Use them for videos or decks the salesperson
  may want during the call. They follow changes to the children; parts `links`, `link`.
  Nested anchors and anchors without `href` are ignored.
- `lock()` resets it to the key screen between calls. Escape doesn't close the key box,
  and right-click is off on it, which keeps a screen share tidy.

## Choreography

```js
import { robinTheme, pulseTheme, flashTitle, onExitIntent }
  from '@machfivetechchicago/machvive-neodigm55-ux/conductor';

await robinTheme('brand');                              // sweep the page
await robinTheme('brand', { context: section, hold: 300, signal });
pulseTheme('marcom');                                   // the slower pulse cycle
flashTitle('danger');                                   // tab title glyph
const off = onExitIntent(() => toast.show('Thanks for visiting!'));
```

`robinTheme` resolves with how many elements it swept. Reduced motion suppresses the
sweep but still flashes the tab — that is information, not movement.

`onExitIntent` fires when the pointer leaves through the **top** of the page, once
per tab session by default (`{ once: 'page' }` for once per load). It uses the
original's storage key, so a visitor on a migrated site is not asked twice.

## Seven things that break an integration

**1. `installTheme()` was never called**, or its selector does not match. Symptom:
components render unthemed. The selector must match an **ancestor** of the themed
elements — a container or `:root` — never a component's tag, because the palette
reaches a shadow root only by inheritance from outside it. A themed component the
palette does not reach logs one `console.warn` saying so.

**2. `data-n55-theme` put inside a shadow root.** `querySelectorAll` does not cross a
shadow boundary, so a sweep finds component **hosts** and nothing within them. Style
internals from `:host([data-n55-theme="brand"])` or the inherited custom properties.

**3. Text coloured with `-deep` instead of `-ink`.** `-deep` on the colour fails WCAG
AA on twelve of thirteen themes. Use `--n55-<name>-ink`, or `-legible` plus
`-legible-ink` when putting text on a theme surface.

**4. `color-scheme` set on `:root` by the page expecting the palette to do it.** The
palette deliberately does not, because it would restyle the host page's controls. The
page opts in with `style="color-scheme: light dark"` or `data-n55-scheme`.

**5. A Poptart inside a transformed container.** `transform` and `filter` create a
containing block that captures `position: fixed`, so it lands in the wrong place.

**6. Effect triggers with no `<neodigm-conductor>` on the page.** `data-n55-shake`,
`data-n55-typeon-click`/`-hover` and `data-n55-notify` are wired by the element, not
by importing the package. Symptom: clicks do nothing and nothing is logged. Put one
`<neodigm-conductor>` anywhere in the page; the functions on `/conductor` need none.

**7. Two navigation authorities.** `<neodigm-legit>`'s `do*` methods already
navigate. If the app *also* navigates after them (a signup-success handler that goes
to verf-link after `doUNVERF()`), or its own guards redirect alongside the navigate
event, the two fight: flicker, or a `/verf-link ↔ /signup` loop that locks the tab.
Let the element decide and keep the app passive. With `pubsub-js`, never make a
command topic a dotted parent of a published event (`AUTH.SIGNUP` vs
`AUTH.SIGNUP.SUCCESS`): delivery is hierarchical, so the event fires the command.

## Browser-only, like all custom elements

Every component evaluates `class extends HTMLElement` at module load, so a static
import during a server render throws `ReferenceError: HTMLElement is not defined`. In
Next.js, Nuxt, Astro, SvelteKit or Remix, import from a client-only path:

```js
useEffect(() => { import('@machfivetechchicago/machvive-neodigm55-ux'); }, []);
```

The `/conductor` subpath is the exception: it has no DOM dependency and imports fine
in Node, which is what makes a build-time theme builder or a CI contrast audit
possible.

## Reference

- [Repository](https://github.com/Mach-Five-Group/machvive-neodigm55-ux) — the README has the full API
- [Wiki](https://github.com/Mach-Five-Group/machvive-neodigm55-ux/wiki) — including the [Icons](https://github.com/Mach-Five-Group/machvive-neodigm55-ux/wiki/Icons) and [Conductor effects](https://github.com/Mach-Five-Group/machvive-neodigm55-ux/wiki/Conductor-Effects) guides
- [npm](https://www.npmjs.com/package/@machfivetechchicago/machvive-neodigm55-ux)
- [Original Neodigm 55](https://github.com/arcanus55/neodigm55) and its [Cheat Sheet](https://github.com/arcanus55/neodigm55/wiki/Cheat-Sheet)
