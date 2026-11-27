# Lantern Keep: Idle Defense — Game Design

日本語タイトル: **ランタンキープ：放置ディフェンス**

## 1. Market research summary (why this concept)

Research was done from knowledge of the market up to late 2026 (the CrazyGames docs host was not reachable from the dev environment; see CRAZYGAMES.md).

| Reference | What works | What we take |
|---|---|---|
| *The Tower – Idle Tower Defense* (mobile hit) | Roguelite runs + permanent workshop upgrades, "number go up", runs of a few minutes | Run → permanent upgrade loop, idle earnings |
| *Random Dice*, *Lucky Defense* (merge-summon TD) | Random summon + drag-to-merge on a small grid, enemies circle the board. Portrait, one thumb | Core battle mechanic (summon / merge / empower) |
| CrazyGames mobile top lists (idle, merge, clicker) | Instant play, no download, cute readable art, short sessions, rewarded ads that feel optional | Under 150 KB, playable in about 5 seconds, cute "kawaii" wisps that work in both Western and Japanese markets |

**Gap we target:** merge-summon TD games are PvP- and gacha-heavy and are not built for idle play in the browser. Idle TD games such as The Tower have little hands-on decision-making. *Lantern Keep* combines a tactile merge board (active play matters) with idle automation that unlocks over time and offline rewards, so the browser tab can stay open and still make progress.

**Differentiators**
- Portrait, one-handed merge TD with **automation unlocks as rewards** (Auto Summon → Auto Merge → Auto Skill). The game literally becomes idle as you progress.
- Manual merging is still *better* than auto-merge (the auto AI only merges when the board is almost full), so active play is always rewarded.
- Warm "last lantern in an endless night" fantasy, cute but not childish. Art and audio are fully procedural, so the build is under 150 KB.

## 2. Concept
> The night has no end. The last Lantern holds back the Gloom. Summon elemental **Wisps**, merge them into stronger spirits, and keep the light alive, even while you sleep.

Session targets: first fun within 10 seconds (summon → merge in the tutorial), a full stage in about 4–5 minutes at x1 (about 2.5 at x2), and meaningful progress in 30 seconds (open the app, collect offline rewards, buy an upgrade).

## 3. Core loop
1. **Battle** (stage of 15 waves, boss every 5 waves) → earn **Moonstones** (soft currency) and **Essence** (from bosses).
2. **Sanctum**: permanent upgrades with Moonstones.
3. **Wisps**: level up each wisp type with Essence + Moonstones; choose a deck of up to 5.
4. Clear a stage → next stage, new regions, features and wisps unlock.
5. Leave → **Idle Lantern** earns Moonstones and Essence offline (4h cap, extendable).
6. Daily quests, Lucky Chest and **Endless Night** give reasons to come back and replay.

## 4. Battle system
- Board: 4×5 rune slots. The path circles the board: portal (bottom-left) → up → across → down → **Lantern** (bottom-right).
- **Glow** (in-run currency) comes from kills. **SUMMON** places a random tier-1 wisp from the deck in a random empty slot. The cost rises with each summon.
- **Merge**: drag a wisp onto an identical one (same type and same stars) → +1 star (max ★7). Damage ×2.25 per star, attack speed +8% per star. Dragging onto another slot moves or swaps.
- **Empower** (5 buttons): spend Glow to give a wisp type +20% damage for this run (max +5).
- Targeting: every wisp attacks the enemy furthest along the path (global range, so placement never punishes small screens).
- **Skills**: *Flare* (40s cooldown, damages all enemies: 22% of max HP to normal enemies, 4% to bosses, plus a share of board power). *Stillness* (60s cooldown, freezes time for 3.5s, unlocked after stage 3).
- Leaks: normal enemy −1 Lantern HP, mini-boss −10, final boss −20. Base HP 20.
- Lose at 0 HP → optional **Rekindle** (rewarded ad, once per run: 60% HP and the field is cleared). You still get rewards for the waves you cleared.

### Wisps
| Wisp | Role | Unlock |
|---|---|---|
| Ember 炎 | splash damage (60% within radius 46) | start |
| Frost 氷 | slow 30% (+4%/star, max 60%; half on bosses) | start |
| Gale 風 | very fast single target | start |
| Volt 雷 | chain lightning (2 + ★/2 jumps) | stage 2 |
| Venom 毒 | poison damage over time, good vs tanks | stage 4 |
| Radiant 光 | slow heavy beam, 25% crit ×3, ×2 vs bosses | stage 7 |
| Terra 大地 | heavy boulders, 12% (+2%/★) chance to stun 0.7s (bosses 30%) | stage 10 |
| Eclipse 蝕 | blades deal +0–100% vs wounded targets, execute non-bosses under 12% (+1%/★) HP | stage 13 |

**Awakening (★7):** a ★7 wisp is *Awakened*: ×1.5 damage, a crown and a rotating prismatic halo, and every 6th attack triggers a nova (80% damage to all enemies within radius 100).

Deck: 3 to 5 types. Fewer types mean more frequent merges (a real strategy choice).

### Enemies
Shade (basic), Flitter (fast), Brute (tank), Mite Swarm (groups of 3), Wraith (35% armor, immune to slow, from stage 2), Splitter (splits into 2 Shades, from stage 3), **Mender** (heals allies within radius 70 by 6% of max HP every 2.4s, from stage 4).
Bosses rotate by stage: **Gloom Golem** (stone skin: 75% damage reduction for 2s every 6s), **Night Hag** (summons Shades), **Abyss Wyrm** (dashes at ×3 speed), **Shroud Moth** (silences 2 random wisps for 3s every 7s; this punishes relying on one carry). A HUD boss bar shows HP and when the shield is active.

## 5. Stages & regions
5 regions × 5 stages, each with its own palette and description: Whispering Woods, Sunken Marsh, Frostfang Pass, Ashen Ruins, Starfall Peak. After stage 25, **Eternal Night N** continues forever (palettes cycle, numbers keep scaling).

**Endless Night** (unlocked after clearing stage 5): infinite waves starting from (cleared − 2) difficulty. Best wave is recorded and raises idle income.

## 6. Progression systems
- **Sanctum** (9 upgrades): Might (×1.08 damage per level, multiplicative), Haste, Fortune, Bulwark, Head Start, Thrift, Precision, Moonlight, Dreaming.
- **Wisp levels** (1–100): ×1.12 damage per level; costs Essence + Moonstones.
- **Automation unlocks**: Auto Summon (clear stage 1), Auto Merge (stage 2), Stillness (stage 3), Auto Skill (stage 6).
- **Daily quests**: 3 random quests per day out of 6 types; rewards scale with progress.
- **Lucky Chest**: every 15 min via rewarded ad, or every 60 min for free when ads are unavailable.

### Dawn (prestige, unlocked by clearing stage 15)
Performing **Dawn** resets stage progress, Moonstones and the Sanctum. In exchange it grants **Sunstones** = ⌊2·(cleared−12)^1.45⌋ (stage 15 → 9, 20 → 40, 30 → 132). Wisp levels, Essence, records, skins and achievements are kept, and features never re-lock (they follow the best-ever stage). Sunstones buy permanent **Dawn Talents**:
Radiance (×1.25 damage per level), Bounty (+30% Moonstones), Bloom (+25% Essence), Memory (start with 3 stages cleared per level), Ember Heart (free ★2 wisps at battle start), Twin Souls (4% chance a summon is ★2), Echo (−8% skill cooldown), Golden Hour (+40% idle rate, +1h cap), Swift Night (x3 speed).
This turns the old stage-25 wall into a repeating loop: first Dawn after ~4h, then roughly every 3–4h, each cycle going further.

### Achievements, skins, events, daily gift
- **27 achievements** (stages, kills, merges, ★5–★7, Endless waves, all bosses, Flare uses, Dawns, login days) reward Essence or Sunstones, and 8 of them unlock **lantern skins**.
- **13 lantern skins**: cosmetic only, never pay-to-win. Classic, Jade, Rose, Azure, Amethyst, Solar, Prism (animated), Daybreak, Moonlit, plus 4 event skins.
- **Seasonal events** (by local date): Hollow Harvest (Oct–Nov), Winter Lights (Dec–mid Jan), Sakura Night (mid Mar–Apr), Firefly Summer (Jul–Aug). Each adds +25% battle Moonstones, themed ambient particles (leaves, snow, petals, fireflies) and a goal of defeating 5,000 enemies for that event's skin.
- **Daily gift**: a 7-day streak calendar (day 7 includes a Sunstone once Dawn is unlocked), with an optional rewarded ad to double it.
- **One-time tips** explain Empower, Flare on bosses, Awakening, Menders and the Moth the first time they matter.
- **Region music**: each region has its own generated chord progression, scale and tempo, and the camp has a calm theme.

## 7. Idle / offline
Rate = 4 × 1.45^(progress−1) Moonstones per minute × Moonlight × Dreaming bonuses (about 20% of active play). Cap is 4h + 1h per Dreaming level + 1h per Golden Hour level. A minimum of 2 minutes away is required. A rewarded ad doubles the claim. Clock rollback gives nothing (negative time is ignored).

## 8. UX principles (mobile)
- Portrait only. A landscape phone shows a "rotate" hint.
- Thumb zone: SUMMON (the biggest button), skills, empower and toggles sit in the bottom 40% of the screen. Navigation is at the bottom.
- All tap targets are at least 44px (most are 48–76px). Text is at least 12px; important numbers are 18–26px.
- Tutorial: 3 contextual prompts (summon → merge with an animated hand → protect). The very first launch goes straight from the title into stage 1.
- Feedback: merge burst, ring effects, screen shake on leaks and boss kills, haptics on Android, damage numbers (optional), banners for waves and bosses.

## 9. Art & audio
- 100% procedural canvas art: cute glowing wisps with faces and star pips, ghostly enemies with glowing eyes, a flickering lantern and a swirling portal. Region palettes change the mood.
- 100% synthesized WebAudio: SFX for every action plus generative ambient music (pad chords and pentatonic plucks). Zero audio files.

## 10. Monetization (see CRAZYGAMES.md)
Rewarded: double battle rewards, double offline rewards, double daily gift, Rekindle, Lucky Chest. Midgame: only at natural breaks (leaving the results screen), never in the first 3 runs, at most once every 3 minutes. The game is fully playable with zero ads.
