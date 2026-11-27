// Verifies every locale has exactly the keys of en.json, same {placeholders},
// and that every key referenced from source/HTML exists.
import fs from 'node:fs';
const en = JSON.parse(fs.readFileSync('locales/en.json', 'utf8'));
const files = fs.readdirSync('locales').filter((f) => f.endsWith('.json'));
let errors = 0;
const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(`locales/${f}`, 'utf8'));
  for (const k of Object.keys(en)) {
    if (!(k in d)) { console.log(`${f}: missing ${k}`); errors++; }
    else if (ph(en[k]) !== ph(d[k])) { console.log(`${f}: placeholder mismatch ${k}`); errors++; }
    else if (!String(d[k]).trim()) { console.log(`${f}: empty ${k}`); errors++; }
  }
  for (const k of Object.keys(d)) if (!(k in en)) { console.log(`${f}: extra ${k}`); errors++; }
}
// Static references
const src = fs.readdirSync('src').map((f) => fs.readFileSync(`src/${f}`, 'utf8')).join('\n') + fs.readFileSync('index.html', 'utf8');
const refs = new Set([...src.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)].map((m) => m[1]).concat([...src.matchAll(/data-i18n(?:-aria)?="([a-zA-Z0-9_.]+)"/g)].map((m) => m[1])));
// Dynamic keys
const data = await import('../src/data.js');
for (const id of data.WISP_IDS) refs.add(`wisp.${id}.name`), refs.add(`wisp.${id}.desc`);
for (const id of Object.keys(data.ENEMIES)) refs.add(`enemy.${id}.name`), refs.add(`enemy.${id}.desc`);
for (const id of data.SANCTUM_IDS) refs.add(`sanctum.${id}.name`), refs.add(`sanctum.${id}.desc`);
for (const r of data.REGIONS) refs.add(`region.${r.id}.name`), refs.add(`region.${r.id}.desc`);
for (const q of data.DAILY_QUESTS) refs.add(`quest.${q.id}`);
for (const f of Object.keys(data.UNLOCKS)) refs.add(`unlock.${f}`);
for (const k of ['sfx', 'music', 'vibrate', 'saver', 'dmgNumbers']) refs.add(`settings.${k}`);
for (let i = 1; i <= 4; i++) refs.add(`result.tip${i}`);
for (const k of ['summon', 'summonMore', 'merge', 'done']) refs.add(`tutorial.${k}`);
for (const k of ['moon', 'essence', 'ember']) refs.add(`item.${k}.name`), refs.add(`item.${k}.desc`);
for (const k of ['flare', 'stillness']) refs.add(`skill.${k}.name`), refs.add(`skill.${k}.desc`);
for (const id of data.DAWN_IDS) refs.add(`talent.${id}.name`), refs.add(`talent.${id}.desc`);
for (const id of data.SKIN_IDS) refs.add(`skin.${id}.name`);
for (const a of data.ACHIEVEMENTS) refs.add(`ach.${a.id}`), refs.add(`achstat.${a.stat}`);
for (const e of data.EVENTS) refs.add(`event.${e.id}.name`), refs.add(`event.${e.id}.desc`);
for (const k of ['empower', 'flare', 'awaken', 'moth', 'mender', 'deck']) refs.add(`tip.${k}`);
for (const k of ['quests', 'achievements', 'collection']) refs.add(`journal.${k}`);
refs.add('battle.wispInfoAwake'); refs.add('battle.wispInfo');
refs.add('item.sun.name'); refs.add('item.sun.desc');
for (let i = 5; i <= 6; i++) refs.add(`result.tip${i}`);
const ignore = new Set(['result.tip', 'tip.', '2d', 'canvas', 'div', 'key', 'mute', 'pause', 'resume']);
for (const k of refs) if (!ignore.has(k) && !(k in en)) { console.log(`referenced but missing: ${k}`); errors++; }
const unused = Object.keys(en).filter((k) => !refs.has(k));
if (unused.length) console.log('unused keys (info):', unused.join(', '));
console.log(errors ? `${errors} locale errors` : `locales OK (${files.length} languages, ${Object.keys(en).length} keys)`);
process.exit(errors ? 1 : 0);
