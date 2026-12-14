// Ring geometry: the polygon your bodies draw is the attack. Chain length
// is measured in half-links (twice the Euclidean perimeter of the squad
// polygon), enclosure is an honest point-in-polygon test, and every number
// the cover prints is computed here, never typed into the renderer.

import { SNAP_DAMAGE, SNAP_OVERSTRETCH, TRAP_DAMAGE } from "./data-tables.js";

export function linkLength(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Chain used, in half-links, around the closed squad polygon.
export function chainUsed(units) {
  let perimeter = 0;
  for (let i = 0; i < units.length; i++) {
    perimeter += linkLength(units[i], units[(i + 1) % units.length]);
  }
  return Math.round(perimeter * 2);
}

// chainLength is the snap limit. The chain's nominal length is
// SNAP_OVERSTRETCH half-links shorter: stretch 4 past nominal, to the
// limit, and the weakest link snaps. Deterministic, no dice anywhere.
export function tensionState(units, chainLength) {
  const used = chainUsed(units);
  const nominal = chainLength - SNAP_OVERSTRETCH;
  return {
    used,
    capacity: chainLength,
    nominal,
    slack: chainLength - used,
    overNominal: used - nominal,
    willSnap: used >= chainLength,
    toSnap: Math.max(0, chainLength - used),
  };
}

// Ray-cast point-in-polygon over tile centres.
export function tileInsideRing(tile, units) {
  let inside = false;
  for (let i = 0, j = units.length - 1; i < units.length; j = i++) {
    const a = units[i];
    const b = units[j];
    const crosses =
      a.y > tile.y !== b.y > tile.y &&
      tile.x < ((b.x - a.x) * (tile.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function trappedFoes(units, foes) {
  return foes.filter((foe) => foe.hp > 0 && tileInsideRing(foe, units));
}

// The weakest link is the longest one: it carries the most strain and is
// where a snap lands. Ties break toward the first link in ring order.
export function weakestLink(units) {
  let best = 0;
  let bestLen = -1;
  for (let i = 0; i < units.length; i++) {
    const len = linkLength(units[i], units[(i + 1) % units.length]);
    if (len > bestLen) {
      bestLen = len;
      best = i;
    }
  }
  return { a: units[best], b: units[(best + 1) % units.length], index: best, length: bestLen };
}

// Exact forecast for closing the loop now: trap damage on everything inside,
// resulting HP printed before the player commits. NO MISS, ever.
export function forecastCloseLoop(units, foes, chainLength) {
  const trapped = trappedFoes(units, foes);
  const tension = tensionState(units, chainLength);
  return {
    trapped: trapped.map((foe) => ({
      name: foe.name,
      damage: TRAP_DAMAGE,
      hpBefore: foe.hp,
      hpAfter: Math.max(0, foe.hp - TRAP_DAMAGE),
    })),
    chainAfter: tension.used,
    capacity: chainLength,
    willSnap: tension.willSnap,
  };
}

// Exact forecast for overstretching: the snap price on both endpoint units
// of the weakest link, as resulting HP.
export function forecastSnap(units, wardenHalves) {
  const link = weakestLink(units);
  const price = (unit) =>
    wardenHalves && (unit.role === "warden" || link.a.role === "warden" || link.b.role === "warden")
      ? Math.ceil(SNAP_DAMAGE / 2)
      : SNAP_DAMAGE;
  return {
    linkA: link.a.name,
    linkB: link.b.name,
    a: { name: link.a.name, hpBefore: link.a.hp, hpAfter: Math.max(0, link.a.hp - price(link.a)), damage: price(link.a) },
    b: { name: link.b.name, hpBefore: link.b.hp, hpAfter: Math.max(0, link.b.hp - price(link.b)), damage: price(link.b) },
  };
}
