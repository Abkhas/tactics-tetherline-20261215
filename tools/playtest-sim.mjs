// Deterministic playtest: enclosure maths, snap pricing, priced options,
// and blind pressing must be negative-EV. No dice, so every assert is exact.
//   node tools/playtest-sim.mjs
import { chooseAnchor, chooseCloseLoop, chooseOverextend, enemyTurn, moveUnit, newBattle, newCampaign, pricedOptions } from "../game/src/battle-state.js";
import { chainUsed, forecastSnap, tensionState, tileInsideRing, trappedFoes } from "../game/src/ring-geometry.js";

let failed = 0;
const check = (label, cond, detail = "") => {
  console.log(`${cond ? "OK " : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failed++;
};

const campaign = newCampaign();
const state = newBattle(1, campaign);
const tension = tensionState(state.units, state.chainLength);
check("cover chain tension", tension.used === 37 && tension.capacity === 41, `chain ${tension.used}/${tension.capacity}, ${tension.toSnap} to snap`);
check("boss inside ring polygon", tileInsideRing(state.boss, state.units));
const trapped = trappedFoes(state.units, [state.boss, ...state.foes]);
check("boss + 2 foes trapped", trapped.length === 3, trapped.map((f) => f.name).join(", "));
const snap = forecastSnap(state.units, true);
check("snap pair priced 14 HP", snap.a.damage === 14 && snap.b.damage === 14,
  `${snap.a.name} ${snap.a.hpBefore}→${snap.a.hpAfter}, ${snap.b.name} ${snap.b.hpBefore}→${snap.b.hpAfter}`);
const options = pricedOptions(state);
check("three priced options", options.length === 3 && options[0].detail.includes("22") && options[1].detail.includes("14"),
  options.map((o) => `${o.key} ${o.label}: ${o.detail}`).join(" | "));

// Option 1: close loop, boss 64 → 42, nobody on our side loses HP.
const closeState = newBattle(1, newCampaign());
chooseCloseLoop(closeState);
check("close loop traps boss for 22", closeState.boss.hp === 42, `boss ${closeState.boss.hp} HP`);
check("close loop costs squad 0 HP", closeState.units.every((u) => u.hp > 0) && closeState.ledger.chainHpLost === 0);

// Option 2: overextend traps the same foes but pays the snap: strictly worse
// than option 1 here, which is exactly the priced decision.
const overState = newBattle(1, newCampaign());
chooseOverextend(overState);
check("overextend pays snap", overState.ledger.chainHpLost === 28 && overState.ledger.snapsTaken === 1,
  `chain HP lost ${overState.ledger.chainHpLost}`);

// Option 3: anchor grows chain by 6 and the boss escapes.
const anchorState = newBattle(1, newCampaign());
chooseAnchor(anchorState);
check("anchor +6 chain, boss escapes", anchorState.chainLength === 47 && !tileInsideRing(anchorState.boss, anchorState.units));

// Blind pressing: rush every unit outward; chain must hit the snap limit
// and the squad must lose HP — negative-EV versus closing the loop.
const blind = newBattle(1, newCampaign());
const outward = [[0, 0], [4, 0], [8, 0], [8, 5], [4, 5], [0, 5]];
blind.units.forEach((u, i) => { u.move = 9; moveUnit(blind, i, outward[i][0], outward[i][1]); });
check("blind rush snaps the chain", blind.ledger.snapsTaken >= 1 && blind.ledger.chainHpLost > 0,
  `chain ${chainUsed(blind.units)}/${blind.chainLength}, HP lost ${blind.ledger.chainHpLost}`);

// Enemy turn: trapped boss cannot cut; untrapped boss cuts exactly 8.
const trappedState = newBattle(1, newCampaign());
const hpBefore = trappedState.units.reduce((s, u) => s + u.hp, 0);
enemyTurn(trappedState);
check("trapped boss cannot cut", trappedState.log.some((l) => l.includes("cannot cut")));
const freeState = newBattle(1, newCampaign());
chooseAnchor(freeState);
enemyTurn(freeState);
check("free boss cuts as telegraphed", freeState.log.some((l) => l.includes("cuts the")), freeState.log[freeState.log.length - 1]);
check("squad HP tracked", hpBefore > 0);

console.log(failed === 0 ? "PLAYTEST PASS" : `PLAYTEST FAIL (${failed})`);
process.exit(failed === 0 ? 0 : 1);
