// Headless balance simulation using the real battle rules.
// Usage: node tools/balance-sim.mjs [runs] [--quiet]
// Simulates a player who only uses idle automation (auto summon/merge/cast),
// spends rewards greedily and performs Dawn (prestige) when progress stalls.
import { Battle } from '../src/battle.js';
import { newSave, computeMods, battleDeck, buySanctum, canBuySanctum, levelWisp, canLevelWisp, unlockedWisps } from '../src/meta.js';
import { canDawn, dawnGain, performDawn, canBuyTalent, buyTalent, DAWN_IDS } from '../src/progression.js';
import { SANCTUM_IDS, sanctumCost, talentCost } from '../src/data.js';

const RUNS = Number(process.argv[2] || 60);
const QUIET = process.argv.includes('--quiet');
const DT = 1 / 30;

function playRun(save, stage, endless, seed) {
  const b = new Battle({ stage, endless, deck: battleDeck(save), mods: computeMods(save), seed });
  b.auto = { summon: true, merge: true, cast: true };
  let t = 0;
  while (!b.over && t < 60 * 40) { b.step(DT); t += DT; b.events.length = 0; }
  return { b, t };
}

function spend(save) {
  let bought = true;
  while (bought) {
    bought = false;
    for (const id of unlockedWisps(save)) if (canLevelWisp(save, id)) { levelWisp(save, id); bought = true; }
    const order = SANCTUM_IDS.filter((id) => canBuySanctum(save, id)).sort((a, b) => sanctumCost(a, save.sanctum[a]) - sanctumCost(b, save.sanctum[b]));
    if (order.length) { buySanctum(save, order[0]); bought = true; }
    const tal = DAWN_IDS.filter((id) => canBuyTalent(save, id)).sort((a, b) => talentCost(a, save.talents[a]) - talentCost(b, save.talents[b]));
    if (tal.length) { buyTalent(save, tal[0]); bought = true; }
  }
}

const save = newSave();
let totalTime = 0;
let losses = 0;
const milestones = {};
if (!QUIET) console.log('run stage result wave  time    moon   ess | might  sun dawns cleared best');
for (let r = 1; r <= RUNS; r++) {
  const stage = save.cleared + 1;
  const { b, t } = playRun(save, stage, false, r * 7919);
  totalTime += t;
  const rw = b.rewards();
  save.moon += rw.moon; save.essence += rw.essence;
  if (b.won) { save.cleared = Math.max(save.cleared, stage); save.bestCleared = Math.max(save.bestCleared, save.cleared); losses = 0; } else losses++;
  for (const m of [5, 10, 15, 20, 25, 30, 40, 50, 60]) if (save.bestCleared >= m && !milestones[m]) milestones[m] = { run: r, h: totalTime / 3600 };
  let dawned = 0;
  // Dawn when stuck (3 losses in a row) and the gain is worthwhile.
  if (losses >= 3 && canDawn(save) && dawnGain(save) >= Math.max(8, save.sunTotal * 0.35)) { dawned = performDawn(save); losses = 0; }
  spend(save);
  if (!QUIET) console.log(
    String(r).padStart(3), String(stage).padStart(5), (b.won ? ' WIN ' : ' lose'), String(b.wave).padStart(5),
    (t / 60).toFixed(1).padStart(6) + 'm', String(rw.moon).padStart(7), String(rw.essence).padStart(5), '|',
    String(save.sanctum.might).padStart(5), String(save.sun).padStart(4), String(save.dawns).padStart(5), String(save.cleared).padStart(7), String(save.bestCleared).padStart(4),
    ` ${(totalTime / 3600).toFixed(2)}h`, dawned ? ` DAWN +${dawned}` : '',
  );
}
console.log('Milestones (best stage: run / hours):', Object.entries(milestones).map(([k, v]) => `${k}: #${v.run} ${v.h.toFixed(1)}h`).join(' · '));
console.log('Talents:', JSON.stringify(save.talents), 'sunTotal', save.sunTotal);
