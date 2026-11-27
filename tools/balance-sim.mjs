// Headless balance simulation using the real battle rules.
// Usage: node tools/balance-sim.mjs [runs]
// Simulates a player who only uses idle automation (auto summon/merge/cast)
// and spends rewards greedily. Reports progression pace.
import { Battle } from '../src/battle.js';
import { newSave, computeMods, battleDeck, buySanctum, canBuySanctum, levelWisp, canLevelWisp, unlockedWisps } from '../src/meta.js';
import { SANCTUM_IDS, sanctumCost, ENDLESS_UNLOCK_STAGE } from '../src/data.js';

const RUNS = Number(process.argv[2] || 60);
const DT = 1 / 30;

function playRun(save, stage, endless, seed) {
  const b = new Battle({ stage, endless, deck: battleDeck(save), mods: computeMods(save), seed });
  b.auto = { summon: true, merge: true, cast: true }; // sim uses all automation
  let t = 0;
  while (!b.over && t < 60 * 40) {
    b.step(DT); t += DT; b.events.length = 0;
  }
  return { b, t };
}

function spend(save) {
  let bought = true;
  while (bought) {
    bought = false;
    for (const id of unlockedWisps(save)) if (canLevelWisp(save, id) && true) { levelWisp(save, id); bought = true; }
    const order = SANCTUM_IDS.filter((id) => canBuySanctum(save, id)).sort((a, b) => sanctumCost(a, save.sanctum[a]) - sanctumCost(b, save.sanctum[b]));
    if (order.length) { buySanctum(save, order[0]); bought = true; }
  }
}

const save = newSave();
let totalTime = 0;
console.log('run stage result wave  time   moon  ess | might haste fort  cleared');
for (let r = 1; r <= RUNS; r++) {
  const stage = save.cleared + 1;
  const { b, t } = playRun(save, stage, false, r * 7919);
  totalTime += t;
  const rw = b.rewards();
  save.moon += rw.moon; save.essence += rw.essence;
  if (b.won) save.cleared = Math.max(save.cleared, stage);
  spend(save);
  console.log(
    String(r).padStart(3), String(stage).padStart(5), (b.won ? ' WIN ' : ' lose'), String(b.wave).padStart(5),
    (t / 60).toFixed(1).padStart(6) + 'm', String(rw.moon).padStart(6), String(rw.essence).padStart(4), '|',
    String(save.sanctum.might).padStart(5), String(save.sanctum.haste).padStart(5), String(save.sanctum.fortune).padStart(5), String(save.cleared).padStart(8),
    ` total ${(totalTime / 3600).toFixed(2)}h`,
  );
}
if (save.cleared >= ENDLESS_UNLOCK_STAGE) {
  const { b } = playRun(save, Math.max(1, save.cleared - 3), true, 42);
  console.log('Endless wave reached:', b.wave, 'reward', b.rewards());
}
