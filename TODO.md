# TODO / Remaining Work

## P0: Before submitting (need the owner's account or devices)
- [ ] **Re-check the official CrazyGames docs** (blocked from the dev environment) for any v3 API or requirement changes, especially the account/Data module behavior on sign-in. Adjust `src/sdk.js` if needed.
- [ ] **Real-device tests**: iPhone (Safari, iOS 16+) and Android (Chrome), including inside the CrazyGames mobile site/app iframe. Check audio unlock, safe areas (notch, home bar), URL-bar resizing, haptics, and heat/battery after 15 minutes.
- [ ] Test in the **CrazyGames QA tool**: SDK init, `rewarded` and `midgame` callbacks, mute setting, Data-module save logged in and out, the sign-in prompt and save merge.
- [ ] Store assets: thumbnails (landscape and portrait per portal spec), cover, and a short gameplay video or GIF (Awakening and Dawn make good hooks).
- [ ] Developer Portal account, upload `dist.zip`, metadata in each language (see CRAZYGAMES.md).
- [ ] Have native speakers proofread es/pt/fr/de/ru/tr/ko/zh. They were written carefully with a shared glossary, but have not had native review.

## P1: Driven by launch data
- [ ] Tune with real metrics (first loss, first Dawn timing, D1/D7 retention, ad opt-in rate). The levers are in BALANCE.md.
- [ ] Optional: CrazyGames leaderboard or score submission for Endless Night, if the platform offers it for this game type.
- [ ] More content packs: wisp #9–10, a 5th boss, new regions with their own art and music themes.

## P2: Nice to have
- [ ] Traditional Chinese (zh-TW) and Indonesian, Polish or Italian if traffic warrants.
- [ ] Event-limited daily quests.

## Done in v1.1 (formerly "post-launch")
- [x] Prestige layer **Dawn** with Sunstones and 9 permanent talents
- [x] New wisps: Terra (stun), Eclipse (execute)
- [x] 4th boss: Shroud Moth, plus a new enemy: Mender (healer)
- [x] ★7 Awakening (crown, halo, nova)
- [x] 27 in-game achievements with rewards
- [x] Boss HP bar in the HUD
- [x] 13 lantern skins, 4 seasonal events with themed particles and event skins
- [x] 7-day daily gift calendar
- [x] One-time contextual tips
- [x] Region-specific generative music
- [x] CrazyGames account sign-in and save merge
- [x] 8 additional languages: es, pt-BR, fr, de, ru, tr, ko, zh (10 total)
- [x] Anti-idle-farming reward fix (rewards scale with kills)
- [x] Crash fix: negative first-frame dt

See DEVELOPMENT_LOG.md for the full history.
