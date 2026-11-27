# CrazyGames Integration & Submission

> **Verification note:** `docs.crazygames.com` and `sdk.crazygames.com` were blocked by the development environment's network policy, so the official docs could not be read live. The SDK v3 API used here was cross-checked against the source of two maintained third-party CrazyGames wrappers published on npm in November 2026 (`@adlad/plugin-crazygames`, `@gamepropel/sdk-crazygames`), which call the official SDK. **Before submitting, re-read the official docs (links below) and run the game in the CrazyGames QA tool.**

Official docs: https://docs.crazygames.com/ · SDK: HTML5 v3 · Requirements: https://docs.crazygames.com/requirements/

## SDK integration status

| Item | Status | Where |
|---|---|---|
| SDK v3 script `https://sdk.crazygames.com/crazygames-sdk-v3.js` | ✅ | `index.html` |
| `await SDK.init()` (6s timeout, game runs without SDK) | ✅ | `src/sdk.js initSdk` |
| `environment` check (`local` / `crazygames` / `disabled`) | ✅ disabled → standalone | `initSdk` |
| `game.loadingStart()` / `loadingStop()` | ✅ around boot | `main.js boot` |
| `game.gameplayStart()` / `gameplayStop()` | ✅ battle start/end, pause, tab hidden, ads | `main.js` |
| `game.happytime()` | ✅ first clear of a stage | `showResults` |
| `ad.requestAd('rewarded', {adStarted, adFinished, adError})` | ✅ reward only on `adFinished` | `showRewarded` |
| `ad.requestAd('midgame', …)` | ✅ natural breaks only | `showMidgame` |
| Mute + pause game during ads | ✅ `adStarted` → audio muted, loop paused | `sdk.js` + `main.js` |
| `game.settings.muteAudio` + `addSettingsChangeListener` | ✅ | `boot` |
| Data module `data.getItem/setItem/removeItem` (cloud save) | ✅ + localStorage fallback | `storageGet/Set` |
| No ads when ads are unavailable (Basic Launch / adblock / no fill) | ✅ ad buttons hide after 2 failures for 10 min; free alternatives remain | `noteAdResult` |
| Account (optional): `user.getUser`, `showAuthPrompt`, `addAuthListener`; keeps the further save | ✅ guarded, no-op off-platform | `sdk.js`, `home.js onUserSignedIn` |
| No external links, no own login, no in-app purchases | ✅ | — |

## Ad placements (designed to respect the player)
| Placement | Type | Rule |
|---|---|---|
| Results → Double Rewards | rewarded | optional, once per result |
| Welcome Back → Double It | rewarded | optional |
| Lantern flickers → Rekindle | rewarded | once per run, optional |
| Lucky Chest | rewarded | every 15 min; **free every 60 min when ads are unavailable** |
| Daily Gift → Double It | rewarded | optional, once per day |
| Leaving the results screen | midgame | not in the first 3 runs; at most every 3 min (on top of SDK limits); never during gameplay or before first play |

No ad is required to progress. Every reward is a bonus.

## Mobile requirements checklist
- [x] Portrait, touch-only, no keyboard dependence. Landscape phones get a rotate prompt.
- [x] Safe-area insets, `viewport-fit=cover`, no page scroll/zoom, no double-tap zoom.
- [x] Initial download: **~335 KB total (13 files; only one ~16–24 KB locale is fetched at runtime)**, zipped ~115 KB. No external assets besides the SDK. Far under the 20 MB mobile-homepage target.
- [x] Fast start: playable within about a second after load. First launch goes title → battle with a 3-step inline tutorial.
- [x] Pauses on `visibilitychange`; audio is suspended when hidden.
- [x] Battery saver option (30 fps, lower DPR, fewer particles). The canvas does not render outside battles.
- [x] Automated testing on emulated iPhone 13, iPhone SE, Pixel 7 (Chromium/Playwright), including a layout pass in all 10 languages at 375×667. **Real-device tests are still required** (see TODO).

## Submission steps (require your account — not done automatically)
1. Create or log in to a CrazyGames **Developer Portal** account: https://developer.crazygames.com/
2. Run `npm install && npm run build`. Upload **`dist.zip`** (or the contents of `dist/`) as an HTML5 game. Entry file: `index.html`.
3. In the portal, test with the **QA tool / preview**: check SDK init, rewarded/midgame callbacks, mute and data-save sync while logged in.
4. Fill in the metadata (suggested copy below). Upload a thumbnail and cover images (to be produced: see TODO).
5. Mark the game as **mobile-friendly, portrait orientation**.
6. Submit for **Basic Launch** (ads are disabled there; the game handles this). After the metrics review, CrazyGames may offer **Full Launch** with monetization.

### Suggested store text
- **Title:** Lantern Keep: Idle Defense
- **Short description (EN):** Summon and merge cute elemental wisps to defend the last lantern in an endless night. An idle merge tower defense that keeps growing even while you're away!
- **Controls:** Tap SUMMON to call wisps. Drag a wisp onto an identical one to merge. Tap skills to blast enemies.
- **Tags:** idle, tower defense, merge, incremental, casual, mobile, strategy
- **Languages:** English, 日本語, Español, Português (BR), Français, Deutsch, Русский, Türkçe, 한국어, 简体中文
- **JA:** かわいい精霊ウィスプを召喚・合体させて、明けない夜から最後のランタンを守り抜く放置系マージ・タワーディフェンス。留守中もランタンは輝き続ける！
