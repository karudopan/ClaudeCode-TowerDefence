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
