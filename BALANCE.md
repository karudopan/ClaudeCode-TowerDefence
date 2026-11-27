# Balance & Numbers

All constants live in `src/data.js` (plus `STAGE_HP_GROWTH` and the reward formula in `src/battle.js`).
Verify any change with `npm run balance -- 150` (headless sim using the real battle code).

## Combat
| Item | Formula |
|---|---|
| Wisp damage | base × 2.25^(★−1) × 1.12^(level−1) × (1 + 0.2·empower) × 1.08^might |
| Attack rate | base × (1 + 0.08(★−1)) × (1 + 0.03·haste) |
| Crit | 5% + 1%·precision, ×2 (Radiant: +25%, ×3) |
| Enemy HP | 16 × 1.12^(wave−1) × 1.7^(stage−1) × type mult (boss ×20–26, final boss ×2.2) |
| Endless HP | 16 × 1.105^(w−1) × (1 + 0.02·max(0,w−40)) × 1.7^(base−1), base = cleared−2 |
| Wave size | min(9 + 1.4·wave, 34) enemies (Mite Swarm spawns 3 at a time) |
| Glow per kill | (2 + ⌊wave/3⌋) × type reward × (1 + 0.08·fortune) |
| Summon cost | (10 + 6·n) × (1 − 0.03·thrift) |
| Empower cost | 40 × 2^level (40 → 640) |
| Lantern HP | 20 + 2·bulwark |

## Rewards
| Source | Moonstones | Essence |
|---|---|---|
| Battle | Σ(1.5 + 0.4·w) over cleared waves × 1.45^(stage−1) × moonlight, ×1.5 on win, ×1.25 in endless | (3/boss + 4 on win) × 1.2^(stage−1) |
| Offline / min | 4 × 1.45^(progress−1) × (1+0.1·moonlight) × (1+0.1·dreaming) × (1+0.01·endlessBest) | 2/h × 1.2^cleared |
| Daily quest | 60 × 1.45^(progress−1) (or Essence 12 × (1+0.2·cleared)) | |
| Lucky chest | 50 × 1.45^(progress−1) | 6 + 1.5·cleared |

## Costs
- Sanctum: `base × growth^level`. Might 20 × 1.16^lv (max 500); Haste 40 × 1.45 (max 40); Fortune 30 × 1.38 (max 150); Bulwark 35 × 1.5 (max 20); Head Start 25 × 1.4; Thrift 50 × 1.55 (max 15); Precision 45 × 1.45 (max 30); Moonlight 60 × 1.4 (max 200); Dreaming 80 × 1.5 (max 20).
- Wisp level: Essence 3 × 1.18^(lv−1), Moonstones 25 × 1.25^(lv−1).

### Design reasoning
Enemy HP grows ×1.7 per stage and rewards grow ×1.45 per stage. Might has a cost-growth/power ratio of ln1.16/ln1.08 ≈ 1.93, and wisp levels have ln1.25/ln1.12 ≈ 1.97. With two main multiplicative sinks plus the additive stats, the number of runs needed per stage stays roughly flat early, then rises slowly. Offline and Endless farming then carry progress.

## Simulated pace (idle-only auto player, greedy spending, no ads, no manual merging)
Run with `npm run balance -- 150`:

| Milestone | Runs | Play time |
|---|---|---|
| Stage 1 clear (first run) | 1 | ~5 min |
| Stage 5 | 5 | ~26 min |
| First loss | ~stage 8 | ~50 min |
| Stage 10 | ~11 | ~1.0 h |
| Stage 17 | ~20 | ~2.3 h |
| Stage 23 | ~40 | ~4.3 h |
| Stage 26+ | grind | 7 h+ (offline/Endless/manual play needed) |

A real player also earns offline income (about 20% of the active rate), quests and chests, and manual merging beats the auto-merge AI. So the human pace is faster, and the "wall" around stage 20–30 is where daily return visits become the main progress driver. That is the intended long-term idle loop.

## Tuning levers (if analytics show problems)
- Too hard early → lower `STAGE_HP_GROWTH` or raise reward base (`1.5 + 0.4w`).
- Wall too abrupt → raise caps on Haste/Fortune, or reduce Might growth to 1.14.
- Offline too strong or weak → the `4 ×` constant in `offlineRatePerMin`.
