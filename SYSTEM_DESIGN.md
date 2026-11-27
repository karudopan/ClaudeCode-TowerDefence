# System Design

## Tech stack
- Vanilla JavaScript (ES modules), HTML/CSS UI overlay + Canvas 2D battlefield. No framework, no images, no audio files.
- Dev: `npm run dev` serves the source folder (http://localhost:8080, add `?mockads` to simulate ads).
- Build: `npm run build` → esbuild bundle + minify → `dist/` (about 130 KB, 5 files) + `dist.zip`.

## Module map (`src/`)
| File | Responsibility |
|---|---|
| `data.js` | All static definitions & tuning constants (wisps, enemies, regions, sanctum, unlocks, costs) |
| `battle.js` | **Pure battle simulation** (no DOM). Fixed-step `step(dt)`, deterministic RNG, emits `events[]` |
| `meta.js` | Save schema, migration, derived modifiers, purchases, offline calc, daily quests, chest |
| `render.js` | Canvas renderer: sprite cache, pre-rendered background, particles, effect queue |
| `main.js` | Controller: boot, screens, HUD, input, loop, rewards, ads flow, tutorial, persistence |
| `ui.js` | DOM helpers (modal stack, toast, screen switching, vibration) |
| `i18n.js` | Locale loading, `t()`, DOM application, number/time formatting |
| `sdk.js` | CrazyGames SDK v3 wrapper with safe fallbacks |
| `audio.js` | WebAudio synth SFX + generative music, mute handling |

`tools/balance-sim.mjs` imports `battle.js` + `meta.js` directly, so balance numbers are measured against the real rules.

## Game loop
- `requestAnimationFrame` runs **only while in battle**. Home screens are static DOM (zero canvas work, so less battery use).
- Simulation uses a fixed 1/30 s step (×1 or ×2 speed), at most 12 steps per frame. Render interpolation is not needed at these speeds.
- Battery saver renders every other frame (about 30 fps), caps DPR at 1.5 and reduces particles.
- When the tab is hidden: the loop stops, `gameplayStop()` is called, audio is suspended and the save is flushed.

## Rendering performance
- DPR is capped at 2. The background (sky, path, cobbles, slots) is pre-rendered once per region and size into an offscreen canvas.
- Wisps (6 types × 7 tiers), enemies and glows are pre-rendered sprites (cached per scale), so a frame is mostly `drawImage`.
- No `shadowBlur` per frame (it is used only inside cached sprites). Particles are capped at 220 (90 in saver mode); floating texts are capped at 30.
- Measured: about 50 fps with 4× CPU throttling in headless Chromium with software rendering (real devices use GPU canvas).

## Input
- Pointer Events with `touch-action: none` on the field. Drag starts on an occupied slot. The drop target is checked 18px above the finger so the finger doesn't hide the wisp. Tapping a wisp shows its info.
- Valid merge targets pulse while dragging. Double-tap zoom, pinch, context menu and text selection are disabled.

## Save system
- Key `lanternkeep_save_v1`, JSON. Writes go to the **CrazyGames Data module** (`SDK.data.setItem`, cloud-synced for logged-in users) and to `localStorage` as a fallback. Reads prefer the SDK.
- `migrate()` merges onto defaults and validates numbers, so adding fields never breaks old saves.
- Saved on: purchases (debounced 400ms), run end, every ~15s, `visibilitychange: hidden`, `pagehide`.

## Offline time
- `save.lastSeen` is updated every second while visible and on hide. On boot and on returning to the tab, `computeOffline()` grants rewards if more than 2 minutes have passed, capped by Dreaming.
- Negative or NaN deltas (clock rollback) give nothing. Rewards earned while away during a battle are queued and shown on the home screen.

## Ads flow (sdk.js)
`showRewarded()` / `showMidgame()` return `{ok, reason}`. `adStarted` → game paused, audio muted, `gameplayStop`. `adFinished/adError` → resume. The reward is granted only when `ok` is true. A failure shows a localized "ad unavailable" toast. Our own midgame interval is 3 minutes on top of the SDK's limits.

## Responsive layout
- `position: fixed; inset: 0` app root. Safe areas via `env(safe-area-inset-*)` on top bar, nav and HUD. `viewport-fit=cover`.
- The battlefield is a logical 360×440 space scaled to fit the flexible `field-wrap` area (a ResizeObserver handles URL-bar changes).
- Short screens (≤640px tall) get a compact HUD. Wide/desktop aspect ratios show a centered phone-width column. Landscape phones show a rotate prompt.
