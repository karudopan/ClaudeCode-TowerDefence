# Development Log

## 2026-11-27 — v1.0.0 (initial complete build)

### 1. Research & planning
- Analyzed the idle TD and merge TD markets (The Tower, Random Dice, Lucky Defense, CrazyGames mobile trends). Chose a portrait merge-summon TD with automation unlocks as the idle layer. Rationale in GAME_DESIGN.md §1.
- The CrazyGames docs host was blocked by the network policy. The SDK v3 API was verified through the source of two npm wrapper packages (read-only, never executed).

### 2. Systems
- `battle.js`: a pure, deterministic simulation (fixed step, seeded RNG) so the balance sim and the game share the same rules.
- `meta.js`: save schema with migration, modifiers, offline rewards, daily quests.

### 3. Localization base
- `locales/en.json`, `locales/ja.json` (203 keys), `t()`, `data-i18n`, auto-detection, live switching, `tools/check-locales.mjs`.

### 4–6. Combat, idle, content
- 6 wisps, 6 enemies, 3 bosses with abilities, 5 regions plus infinite Eternal Night, Endless mode, 2 skills, empower, 3 automation unlocks, 9 Sanctum upgrades, wisp levels up to 100, offline earnings, daily quests, Lucky Chest.

### 7–8. UI, art, audio
- Procedural sprite-cached canvas art, CSS game UI with an inline SVG icon set, bottom-nav one-handed layout, modals and toasts, tutorial with an animated hand. Synthesized SFX and generative music.

### 9. Balance
- Iterated with `tools/balance-sim.mjs` (an idle-only auto player):
  - v1: stage HP ×1.72/stage, additive Might → hard wall at stage 10–11 (dead end).
  - v2: multiplicative Might ×1.08 with cost ×1.16, HP ×1.55 → far too easy (stage 55 in 5h, no losses).
  - v3: HP ×1.7, rewards ×1.45 per stage, halved base rewards → first loss around stage 8 (~50 min), stage 17 at ~2.3h, then an offline/Endless-supported grind. **Adopted.**
  - Offline income set to about 20% of the active rate.

### 10. SDK
- Wrapper with init timeout, environment handling, gameplay start/stop de-duplication, ad mute/pause, data-module save, a 3-minute midgame interval, and ad-failure suppression for Basic Launch.

### 11–12. Verification (Playwright, emulated iPhone 13 / iPhone SE / Pixel 7)
- Full first-time flow in EN and JA: title → tutorial summon → drag-merge → stage clear → results → home tabs → settings.
- Ad flows with `?mockads`: offline ×2, Lucky Chest, Rekindle, results ×2, pause → retreat.
- **Bugs found and fixed:**
  - Canvas sized before the empower row was built (the HUD overlapped the field) → build first + ResizeObserver.
  - The tutorial could stall without a matching pair → the first summons are guaranteed to match.
  - The battle loop did not restart after the revive ad → explicit restart after revive.
  - The skill cooldown number overlapped the label.
  - Toggle labels were truncated in EN → wrapping labels.
  - Settings labels were centered.
- Performance: about 50 fps average under 4× CPU throttling (software rendering) in a late-game Endless battle.

### 13. Build
- `npm run build` → `dist/` ~130 KB, `dist.zip` ~45 KB.

## 2026-11-27 — v1.1.0 (all post-launch features before launch)

### New systems
- **Dawn prestige** (`progression.js`): Sunstones = ⌊2·(cleared−12)^1.45⌋, 9 talents. Unlocks now follow `bestCleared`, so nothing re-locks after a Dawn.
- **Content**: Terra Wisp (stun), Eclipse Wisp (execute), Mender enemy (healer), Shroud Moth boss (silences wisps), ★7 Awakening (×1.5 damage + nova).
- **Retention**: 27 achievements, 13 lantern skins, 4 seasonal events (date-based, with themed particles and event skins), 7-day daily gift, one-time tips.
- **Presentation**: boss HP bar, per-region generative music, prismatic Awakened halo, skin-aware lantern, Dawn flash effect.
- **Platform**: CrazyGames sign-in prompt, auth listener, local/cloud save merge by progress score.
- **Localization**: +8 languages (es, pt-BR, fr, de, ru, tr, ko, zh), 350 keys each, a language picker grid, and locale-aware number formatting.
- **Refactor**: `main.js` split into `main.js` (battle), `home.js` (menus) and `state.js` (shared state).

### Balance
- The sim now models Dawn (perform it after 3 straight losses if the gain is worthwhile). Results: stage 30 at 8.1h, 40 at 12.3h, 50 at 22.3h, with a Dawn roughly every 3.5h. The v1.0 hard wall at stage ~26 is gone.
- Found by testing: a zero-kill Endless run paid full rewards (245K Moonstones). Rewards are now ×(0.25 + 0.75·kill ratio).

### Bugs found and fixed in v1.1 QA
- A negative first-frame dt from rAF made time go negative, so a color index went out of range and threw (`slice` of undefined). Clamped.
- Several achievement toasts stacked over the board and hid the Awaken banner → merged into one compact notice; battle toasts are smaller.
- A forced out-of-season event showed "ends in 0s" → end date rolls forward.
- Tutorial/tip text covered the top lane → moved to the decorative strip at the bottom of the field.
- Event card pushed the Play button below the fold → moved under the stage card.
- Long durations ("87h 10m") → "3d 15h".
- i18n layout on 375px: the stage label was truncated (now 2 lines), toggle labels broke mid-word in 6 languages (reworded), the German Flare label and Russian Stillness label overflowed (shortened), the Moonstone chip truncated with 3 currencies (compact chips), and result modals were too tall on the iPhone SE (compact modal media query).

### Verification
- Playwright flows: first-run tutorial, full stage clear, all home tabs and Journal segments, daily gift, offline ×2, chest, Rekindle, results ×2, pause → retreat, Dawn confirm and talents, Awakening, Moth boss, Mender, event skins, all 10 languages at 375×667 with an overflow scan. No page errors.
- Performance: 42–50 fps at 4× CPU throttle (software rendering) in late-game Endless with snow and the animated skin.
- Build: `dist/` 335 KB (13 files; one locale loaded at runtime), `dist.zip` 115 KB.
