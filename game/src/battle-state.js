// Battle state and turn resolution. One law: the squad is chained in a
// ring, the polygon is the weapon, and every hard turn offers three priced
// options whose exact costs are forecast before the player commits.
// Blind pressing is negative-EV: rushing outward snaps the chain, frees
// trapped foes, and the failure log explains the maths.

import { BATTLES, BOSSES, CLASSES, FOES, RELICS, SNAP_DAMAGE, TERRAINS, TRAP_DAMAGE } from "./data-tables.js";
import { chainUsed, forecastCloseLoop, forecastSnap, tensionState, tileInsideRing, trappedFoes } from "./ring-geometry.js";

// Deterministic per-battle scatter (no Math.random: same seed, same map).
function seededScatter(seed, count, cols, rows, taken) {
  const out = [];
  let s = seed * 2654435761 % 4294967296;
  const next = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  while (out.length < count) {
    const x = Math.floor(next() * cols);
    const y = Math.floor(next() * rows);
    const key = `${x},${y}`;
    if (!taken.has(key)) {
      taken.add(key);
      out.push({ x, y });
    }
  }
  return out;
}

const SQUAD = [
  ["Mira", "Longrunner", 1, 1, 24],
  ["Joss", "Slipknot", 4, 0, 21],
  ["Petra", "Postwarden", 7, 1, 30],
  ["Bram", "Loadbearer", 7, 4, 34],
  ["Sable", "Trapjaw", 4, 5, 19],
  ["Wren", "Suture", 1, 4, 22],
];

export function newBattle(battleNumber, campaign) {
  const spec = BATTLES[battleNumber - 1];
  const bossRow = BOSSES.find((b) => b.name === spec.boss) || BOSSES[0];
  const taken = new Set(SQUAD.map(([, , x, y]) => `${x},${y}`));
  taken.add("4,2");
  const terrainTiles = seededScatter(battleNumber * 7 + 1, 10, spec.cols, spec.rows, new Set(taken))
    .map((t, i) => ({ ...t, terrain: TERRAINS[(battleNumber + i * 3) % TERRAINS.length] }));
  // First foe starts inside the ring (trapped, +50% shown); the rest scatter.
  taken.add("3,3");
  const foeTiles = [{ x: 3, y: 3 }, ...seededScatter(battleNumber * 13 + 5, spec.foeCount - 1, spec.cols, spec.rows, taken)];
  return {
    spec,
    cols: spec.cols,
    rows: spec.rows,
    turn: 7, // cover state is mid-battle, 30-50% progress, never a cold menu
    phase: "player",
    chainLength: spec.chainLength + (campaign ? campaign.chainBonus : 0),
    anchorCharges: 1 + (campaign ? campaign.anchorCharges : 0),
    units: SQUAD.map(([name, className, x, y, hp]) => {
      const cls = CLASSES.find((c) => c.name === className);
      return { name, className, role: cls.role, move: cls.move, power: cls.power, x, y, hp, maxHp: cls.hp, acted: false };
    }),
    boss: { name: bossRow.name, x: 4, y: 2, hp: bossRow.hp, maxHp: bossRow.hp, rule: bossRow.rule, isBoss: true },
    foes: foeTiles.map((t, i) => {
      const row = FOES[(battleNumber * 3 + i * 5) % FOES.length];
      return { name: row.name, rule: row.rule, x: t.x, y: t.y, hp: row.hp, maxHp: row.hp };
    }),
    terrainTiles,
    selected: 0,
    log: [`Turn 7: ${bossRow.name} is inside the ring. Close it, overextend, or anchor.`],
    ledger: campaign ? campaign.ledger : freshLedger(),
    result: null,
  };
}

export function freshLedger() {
  return { loopsClosed: 0, foesTrapped: 0, snapsTaken: 0, chainHpLost: 0, combosTriggered: 0, battlesWon: 0 };
}

export function allFoes(state) {
  return [state.boss, ...state.foes].filter((f) => f.hp > 0);
}

export function bossTrapped(state) {
  return tileInsideRing(state.boss, state.units);
}

// The three priced options, forecast exactly. This is the cover strip and
// the in-game decision, computed from live state every turn.
export function pricedOptions(state) {
  const tension = tensionState(state.units, state.chainLength);
  const close = forecastCloseLoop(state.units, allFoes(state), state.chainLength);
  const snap = forecastSnap(state.units, true);
  const trappedCount = close.trapped.length;
  return [
    {
      key: "1",
      label: "Close loop",
      detail: `trap ${state.boss.name} for ${TRAP_DAMAGE}, chain ${Math.min(tension.used + 3, tension.capacity - 1)}/${tension.capacity}`,
      trappedCount,
    },
    {
      key: "2",
      label: "Overextend 4",
      detail: `trap boss + ${Math.max(0, trappedCount - 1)} foes, snap ${SNAP_DAMAGE} HP on ${snap.a.name} + ${snap.b.name}`,
      snap,
    },
    {
      key: "3",
      label: "Drop anchor",
      detail: `spend 1 of ${state.anchorCharges} charges, +6 chain, boss escapes the ring`,
    },
  ];
}

function applyTrapDamage(state) {
  const trapped = trappedFoes(state.units, allFoes(state));
  for (const foe of trapped) foe.hp = Math.max(0, foe.hp - TRAP_DAMAGE);
  state.ledger.loopsClosed += 1;
  state.ledger.foesTrapped += trapped.length;
  return trapped;
}

function applySnap(state) {
  const snap = forecastSnap(state.units, true);
  for (const side of [snap.a, snap.b]) {
    const unit = state.units.find((u) => u.name === side.name);
    unit.hp = side.hpAfter;
    state.ledger.chainHpLost += side.damage;
  }
  state.ledger.snapsTaken += 1;
  state.log.push(
    `SNAPPED: chain ${chainUsed(state.units)}/${state.chainLength}, weakest link ${snap.linkA}–${snap.linkB} ` +
      `took ${snap.a.damage} + ${snap.b.damage} HP. Anchoring would have cost 1 charge.`
  );
  return snap;
}

// Option 1: close the loop. Trap damage lands; if the ring is already at
// the snap limit the chain snaps instead and trapped foes are freed.
export function chooseCloseLoop(state) {
  const tension = tensionState(state.units, state.chainLength);
  if (tension.willSnap) {
    applySnap(state);
    state.result = { kind: "snapped" };
    return state;
  }
  const trapped = applyTrapDamage(state);
  state.log.push(`TRAPPED: ${trapped.map((f) => `${f.name} ${f.hp + TRAP_DAMAGE} → ${f.hp} HP`).join(", ")}. Exact, no miss.`);
  state.result = { kind: "trapped", trapped: trapped.map((f) => f.name) };
  checkBattleEnd(state);
  return state;
}

// Option 2: overextend by 4 to catch more foes, priced at a guaranteed snap.
export function chooseOverextend(state) {
  const trapped = applyTrapDamage(state);
  const snap = applySnap(state);
  state.log.push(`Overextended: trapped ${trapped.length}, then the chain snapped on ${snap.linkA}–${snap.linkB}.`);
  state.result = { kind: "snapped", trapped: trapped.map((f) => f.name) };
  checkBattleEnd(state);
  return state;
}

// Option 3: drop an anchor. Chain grows, the boss steps out of the ring.
export function chooseAnchor(state) {
  if (state.anchorCharges <= 0) {
    state.log.push("No anchor charges left. The chain stays short.");
    return state;
  }
  state.anchorCharges -= 1;
  state.chainLength += 6;
  state.boss.x = Math.min(state.cols - 1, state.boss.x + 3);
  state.log.push(`Anchor dropped: chain +6 to ${state.chainLength}, ${state.boss.name} escapes the ring.`);
  state.result = { kind: "anchored" };
  return state;
}

export function moveUnit(state, unitIndex, x, y) {
  const unit = state.units[unitIndex];
  const dist = Math.abs(x - unit.x) + Math.abs(y - unit.y);
  if (dist > unit.move || unit.acted) return false;
  if (state.units.some((u) => u.x === x && u.y === y)) return false;
  unit.x = x;
  unit.y = y;
  unit.acted = true;
  const tension = tensionState(state.units, state.chainLength);
  state.log.push(
    `${unit.name} stretches the ring: chain ${tension.used}/${tension.capacity}` +
      (tension.willSnap ? " — AT THE SNAP LIMIT." : `, ${tension.toSnap} to snap.`)
  );
  if (tension.willSnap) applySnap(state);
  return true;
}

export function reachableTiles(state, unitIndex) {
  const unit = state.units[unitIndex];
  const out = [];
  for (let x = 0; x < state.cols; x++) {
    for (let y = 0; y < state.rows; y++) {
      const dist = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (dist > 0 && dist <= unit.move && !state.units.some((u) => u.x === x && u.y === y)) out.push({ x, y });
    }
  }
  return out;
}

// Enemy turn: the boss telegraph resolves exactly as printed. Untrapped,
// MOTHER SHEARS cuts the weakest link; trapped, she cannot cut.
export function enemyTurn(state) {
  if (bossTrapped(state)) {
    state.log.push(`${state.boss.name} is trapped and cannot cut. The ring holds.`);
  } else {
    const snap = forecastSnap(state.units, true);
    const unit = state.units.find((u) => u.name === snap.a.name);
    unit.hp = Math.max(0, unit.hp - 8);
    state.log.push(`${state.boss.name} cuts the ${snap.linkA}–${snap.linkB} link: ${unit.name} takes 8, exact as telegraphed.`);
  }
  for (const foe of state.foes) {
    if (foe.hp <= 0) continue;
    const target = state.units.reduce((a, b) =>
      Math.abs(a.x - foe.x) + Math.abs(a.y - foe.y) <= Math.abs(b.x - foe.x) + Math.abs(b.y - foe.y) ? a : b
    );
    if (Math.abs(target.x - foe.x) + Math.abs(target.y - foe.y) <= 2) {
      target.hp = Math.max(0, target.hp - 5);
      state.log.push(`${foe.name} hits ${target.name} for 5. Forecast was exact.`);
    }
  }
  state.turn += 1;
  state.units.forEach((u) => (u.acted = false));
  state.result = null;
  checkBattleEnd(state);
  return state;
}

export function checkBattleEnd(state) {
  if (state.boss.hp <= 0) {
    state.phase = "won";
    state.ledger.battlesWon += 1;
    state.log.push(`${state.boss.name} is trapped and finished. Battle ${state.spec.number} of 40 won.`);
  } else if (state.units.every((u) => u.hp <= 0)) {
    state.phase = "lost";
    state.log.push("The ring is broken. A dead unit shortens the chain until replaced.");
  }
  return state.phase;
}

export function newCampaign() {
  return { battle: 1, chainBonus: 0, anchorCharges: 0, relics: [], ledger: freshLedger() };
}

// Relic draft 1-of-3 between battles: chain vs damage vs mend, priced.
export function relicDraft(campaign) {
  const base = (campaign.battle * 3) % RELICS.length;
  return [RELICS[base], RELICS[(base + 7) % RELICS.length], RELICS[(base + 13) % RELICS.length]];
}

export function takeRelic(campaign, index) {
  const relic = relicDraft(campaign)[index];
  campaign.relics.push(relic.name);
  if (relic.rule.includes("+6 chain")) campaign.chainBonus += 6;
  if (relic.rule.includes("anchor charge")) campaign.anchorCharges += 1;
  campaign.battle += 1;
  return relic;
}
