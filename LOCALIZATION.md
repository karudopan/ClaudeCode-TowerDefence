# Localization

## Structure
- 10 languages: `en` (source of truth), `ja`, `es`, `pt` (Brazilian), `fr`, `de`, `ru`, `tr`, `ko`, `zh` (Simplified). 350 keys each, flat `key → string` maps. Placeholders use `{name}`.
- Code never contains player-facing text. It calls `t('key', params)`. HTML uses `data-i18n="key"` / `data-i18n-aria="key"`.
- Dynamic keys follow patterns: `wisp.<id>.name|desc`, `enemy.<id>.name|desc`, `sanctum.<id>.name|desc`, `region.<id>.name|desc`, `quest.<id>`, `unlock.<feature>`, `skill.<id>.name|desc`, `item.<id>.name|desc`.
- `npm run check-locales` verifies that every locale has all keys, has no extra keys, has matching placeholders, and that every key referenced by code exists.

## Language selection
1. First launch: `navigator.languages` is checked in order; the first supported base code wins (`ja-JP` → ja, `pt-PT` → pt, `zh-TW` → zh). Anything else → English.
2. Can be changed anytime from Settings (or the globe button on the title screen). The choice is saved in the save file and kept on the next launch.
3. Switching re-applies all `data-i18n` nodes and re-renders the current screen or HUD instantly. No reload.

## Adding a language
1. Copy `en.json` to `xx.json` and translate every value.
2. Add `{ id: 'xx', name: 'Native name' }` to `LANGS` in `src/i18n.js`.
3. Run `npm run check-locales` and test the layout on a 360px-wide phone.

## Layout rules (EN/JA length differences)
- Buttons allow 2-line wrapping. Toggle labels wrap (`keep-all` for JA). Long labels never use fixed widths.
- Numbers use a shared compact format (1.23K / 4.5M / 7.8B / 1T / aa…), the same in both languages.
- Tested at 390×844 (iPhone 13) and 412×915 (Pixel 7) in EN/JA, and at **375×667 (iPhone SE) in all 10 languages** with an automated overflow check.
- Battle toggles use "Auto + short verb" so they break between words. German Flare is "Lichtstoß" and Russian Stillness is "Стазис", both shortened to fit 76px buttons.
- Latin-script languages keep the brand "LANTERN KEEP" and localize the subtitle. ja/ko/zh use fully localized titles (ランタンキープ / 랜턴 킵 / 守灯人).

## Glossary / 用語集
| EN | JA | Note |
|---|---|---|
| Lantern Keep: Idle Defense | ランタンキープ：放置ディフェンス | title |
| Lantern | ランタン | the base you protect |
| Wisp | ウィスプ | towers; "Ember Wisp" → 炎のウィスプ |
| Summon / Merge | 召喚 / 合体 | |
| Empower (in-run) | パワーアップ | resets each battle |
| Upgrade (Sanctum) | 強化 | permanent |
| Level up (Wisp) | レベルアップ | permanent |
| Glow (battle currency) | 灯り | not "Ember", to avoid clashing with the Ember Wisp |
| Moonstones | 月光石 | soft currency |
| Essence | エッセンス | boss currency |
| Sanctum | 聖域 | |
| Flare / Stillness | フレア / 静止の刻 | skills |
| Endless Night | 無限の夜 | mode |
| Wave / Stage / Boss | ウェーブ / ステージ / ボス | |
| Journal (tab) | 記録 | quests, bestiary, records |
| Rekindle (revive) | 再点火 | rewarded ad |

## Style
- EN: short, punchy, second person ("Tap SUMMON to call a Wisp!"). Title Case for names.
- JA: plain and friendly casual style in prompts (〜しよう！), polite style for system messages (〜しました／〜ください). Full-width punctuation 「」！？. No literal translation.

## Multilingual glossary
| EN | ES | PT-BR | FR | DE | RU | TR | KO | ZH |
|---|---|---|---|---|---|---|---|---|
| Wisp | Espíritu | Espírito | Follet | Irrlicht | Дух | Ruh | 위습 | 灵火 |
| Lantern | Farol | Lanterna | Lanterne | Laterne | Фонарь | Fener | 랜턴 | 提灯 |
| Glow | Brillo | Brilho | Lueur | Glimmer | Сияние | Işıltı | 불빛 | 灯火 |
| Moonstones | Piedras lunares | Pedras da Lua | Pierres de lune | Mondsteine | Лунные камни | Ay Taşı | 월광석 | 月光石 |
| Essence | Esencia | Essência | Essence | Essenz | Эссенция | Öz | 정수 | 精华 |
| Sunstones | Piedras solares | Pedras do Sol | Pierres de soleil | Sonnensteine | Солнечные камни | Güneş Taşı | 태양석 | 曦光石 |
| Sanctum | Santuario | Santuário | Sanctuaire | Heiligtum | Святилище | Tapınak | 성소 | 圣殿 |
| Dawn | Amanecer | Alvorada | Aube | Morgenröte | Рассвет | Şafak | 새벽 | 黎明 |
| Summon / Merge | Invocar / Fusionar | Invocar / Fundir | Invoquer / Fusionner | Beschwören / Verschmelzen | Призвать / Объединить | Çağır / Birleştir | 소환 / 합성 | 召唤 / 合成 |
| Awaken | Despertar | Despertar | Éveil | Erwachen | Пробуждение | Uyanış | 각성 | 觉醒 |

Tone: ES/PT/FR/TR/RU address the player informally (tú / você / tu / sen; RU uses вы for polite clarity), DE uses du, KO uses polite 해요체, ZH uses neutral, friendly prompts.
