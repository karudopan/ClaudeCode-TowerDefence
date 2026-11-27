# TODO / Remaining Work

## P0 — Before submitting (need the owner's account or devices)
- [ ] **Re-check the official CrazyGames docs** (blocked from the dev environment) for any v3 API or requirement changes; adjust `src/sdk.js` if needed.
- [ ] **Real-device tests**: iPhone (Safari, iOS 16+) and Android (Chrome), including the CrazyGames mobile site/app iframe. Check audio unlock, safe areas (notch, home bar), URL-bar resizing, haptics and heat after 15 minutes.
- [ ] Test in the **CrazyGames QA tool**: SDK init, `rewarded`/`midgame` callbacks, mute setting, data-module save while logged in and logged out.
- [ ] Create store assets: thumbnail (landscape and portrait sizes per portal spec), cover and promo video or GIF. Use in-game screenshots (`npm run dev` + a phone) as the base.
- [ ] Developer Portal account, upload `dist.zip`, metadata (see CRAZYGAMES.md).

## P1 — Quality improvements after launch data
- [ ] Analytics-driven balance (first-loss stage, session length, D1 retention). Tune the levers in BALANCE.md.
- [ ] More wisp types (e.g., Earth stun, Shadow execute) and a 4th boss.
- [ ] Wisp "awakening" at ★7 with a special effect.
- [ ] Prestige layer ("Dawn": reset stages for a permanent multiplier) for players past the stage 25–30 wall.
- [ ] Achievements (CrazyGames does not require them; in-game only).
- [ ] Boss HP bar in the HUD.

## P2 — Nice to have
- [ ] Additional languages (es, pt-BR, de, fr, ko, zh). The structure is ready (see LOCALIZATION.md).
- [ ] Optional CrazyGames account features (username display, invite link) if useful.
- [ ] Seasonal events or skins.

## Done
See DEVELOPMENT_LOG.md.
