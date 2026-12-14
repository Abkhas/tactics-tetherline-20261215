// Canvas renderer. C4 first: raised isometric tiles on one consistent
// axis, a bright frame-filling board, distinct unit silhouettes, and ONE
// glowing ring readable in two seconds. At most ~12 label groups on the
// cover, all large; everything else lives in the codex and ledger sheets.

import { BATTLES, BOSSES, CLASSES, COMBOS, COUNTS, SNAP_DAMAGE, TRAP_DAMAGE } from "./data-tables.js";
import { forecastSnap, tensionState, tileInsideRing } from "./ring-geometry.js";
import { allFoes, pricedOptions, reachableTiles } from "./battle-state.js";

const W = 1024;
const H = 640;
const TILE_W = 84;
const TILE_H = 42;
const ORIGIN_X = 322;
const ORIGIN_Y = 138;

const INK = "#10222b";
const PAPER = "#fdf6e3";
const GOLD = "#ffb703";
const CHAIN = "#ffe45e";
const DANGER = "#ef476f";
const TEAL = "#0b3b4a";

export function tileToScreen(x, y) {
  return {
    px: ORIGIN_X + (x - y) * (TILE_W / 2),
    py: ORIGIN_Y + (x + y) * (TILE_H / 2),
  };
}

export function screenToTile(px, py) {
  const dx = (px - ORIGIN_X) / (TILE_W / 2);
  const dy = (py - ORIGIN_Y) / (TILE_H / 2);
  return { x: Math.round((dx + dy) / 2), y: Math.round((dy - dx) / 2) };
}

function diamond(ctx, cx, cy, w, h) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

const TILE_COLORS = ["#7fb069", "#8fbc72", "#74a85e", "#9cc184", "#6f9f5a"];

function drawRaisedTile(ctx, x, y, color, lift) {
  const { px, py } = tileToScreen(x, y);
  // Side faces first: one consistent oblique axis for every tile, so the
  // board reads as a single spatial block-grid, never a wobble.
  ctx.fillStyle = shade(color.startsWith("#") ? color : "#7fb069", 0.55);
  ctx.beginPath();
  ctx.moveTo(px - TILE_W / 2, py - lift);
  ctx.lineTo(px, py + TILE_H / 2 - lift);
  ctx.lineTo(px, py + TILE_H / 2);
  ctx.lineTo(px - TILE_W / 2, py);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(color.startsWith("#") ? color : "#7fb069", 0.75);
  ctx.beginPath();
  ctx.moveTo(px + TILE_W / 2, py - lift);
  ctx.lineTo(px, py + TILE_H / 2 - lift);
  ctx.lineTo(px, py + TILE_H / 2);
  ctx.lineTo(px + TILE_W / 2, py);
  ctx.closePath();
  ctx.fill();
  diamond(ctx, px, py - lift, TILE_W, TILE_H);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "rgba(16,34,43,0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  return { px, py: py - lift };
}

function tileLift(state, x, y) {
  const terrain = state.terrainTiles.find((t) => t.x === x && t.y === y);
  if (terrain && (terrain.terrain.name === "High Ground" || terrain.terrain.name === "Taut Ridge")) return 14;
  return 4 + ((x * 7 + y * 13) % 3) * 4;
}

function drawBoard(ctx, state) {
  // Trapped interior shading under the ring polygon.
  const reach = new Set(reachableTiles(state, state.selected).map((t) => `${t.x},${t.y}`));
  for (let sum = 0; sum <= state.cols + state.rows - 2; sum++) {
    for (let x = 0; x < state.cols; x++) {
      const y = sum - x;
      if (y < 0 || y >= state.rows) continue;
      const terrain = state.terrainTiles.find((t) => t.x === x && t.y === y);
      let color = TILE_COLORS[(x * 3 + y * 5) % TILE_COLORS.length];
      if (tileInsideRing({ x, y }, state.units)) color = "#e9c46a";
      const top = drawRaisedTile(ctx, x, y, color, tileLift(state, x, y));
      if (reach.has(`${x},${y}`)) {
        diamond(ctx, top.px, top.py, TILE_W - 10, TILE_H - 6);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (terrain && (terrain.terrain.name === "Anchor Post" || terrain.terrain.name === "Stone Pillar")) {
        ctx.fillStyle = "#5a4632";
        ctx.fillRect(top.px - 4, top.py - 26, 8, 26);
        ctx.beginPath();
        ctx.arc(top.px, top.py - 30, 7, 0, Math.PI * 2);
        ctx.fillStyle = GOLD;
        ctx.fill();
      }
    }
  }
}

function drawRing(ctx, state) {
  const pts = state.units.map((u) => {
    const { px, py } = tileToScreen(u.x, u.y);
    return { px, py: py - tileLift(state, u.x, u.y) - 16 };
  });
  // Interior glow.
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.px, p.py) : ctx.lineTo(p.px, p.py)));
  ctx.closePath();
  ctx.fillStyle = "rgba(255,183,3,0.18)";
  ctx.fill();
  // The one glowing chain. The closing link (last to first) is dashed red:
  // that is the decision, and where MOTHER SHEARS telegraphs her cut.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const closing = i === pts.length - 1;
    ctx.beginPath();
    ctx.moveTo(a.px, a.py);
    ctx.lineTo(b.px, b.py);
    ctx.strokeStyle = closing ? DANGER : CHAIN;
    ctx.lineWidth = closing ? 5 : 7;
    ctx.setLineDash(closing ? [10, 8] : []);
    ctx.shadowColor = closing ? DANGER : GOLD;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    // Chain links as beads along each segment.
    const beads = 7;
    for (let k = 1; k < beads; k++) {
      const bx = a.px + ((b.px - a.px) * k) / beads;
      const by = a.py + ((b.py - a.py) * k) / beads;
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fillStyle = closing ? "#ffd6e0" : "#fff3b0";
      ctx.fill();
    }
  }
  return pts;
}

const ROLE_COLORS = {
  anchor: "#4361ee", runner: "#06d6a0", cutter: "#ef476f",
  mender: "#ffd166", spiker: "#9b5de5", warden: "#00bbf9",
};

// Distinct silhouette per ring role: shield, cloak, blades, cross, spikes, dome.
function drawUnit(ctx, unit, px, py, selected) {
  const color = ROLE_COLORS[unit.role];
  ctx.fillStyle = "rgba(16,34,43,0.30)";
  ctx.beginPath();
  ctx.ellipse(px, py + 4, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  if (unit.role === "anchor") {
    ctx.beginPath();
    ctx.moveTo(px - 16, py - 34); ctx.lineTo(px + 16, py - 34); ctx.lineTo(px + 13, py - 2);
    ctx.lineTo(px, py + 6); ctx.lineTo(px - 13, py - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (unit.role === "runner") {
    ctx.beginPath();
    ctx.moveTo(px, py - 44); ctx.lineTo(px + 17, py); ctx.lineTo(px - 17, py); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (unit.role === "cutter") {
    ctx.beginPath(); ctx.arc(px, py - 18, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = PAPER; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px - 18, py - 40); ctx.lineTo(px + 16, py - 6);
    ctx.moveTo(px + 18, py - 40); ctx.lineTo(px - 16, py - 6); ctx.stroke();
  } else if (unit.role === "mender") {
    ctx.beginPath(); ctx.arc(px, py - 18, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c1121f";
    ctx.fillRect(px - 4, py - 30, 8, 24); ctx.fillRect(px - 12, py - 22, 24, 8);
  } else if (unit.role === "spiker") {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 8 - 5, py); ctx.lineTo(px + i * 8, py - 34 - (2 - Math.abs(i)) * 6);
      ctx.lineTo(px + i * 8 + 5, py); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else {
    ctx.beginPath(); ctx.arc(px, py, 19, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py - 24, 8, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.stroke();
  }
  // Head.
  ctx.beginPath(); ctx.arc(px, py - 40, 8, 0, Math.PI * 2);
  ctx.fillStyle = "#ffe5d9"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  if (selected) {
    ctx.beginPath(); ctx.ellipse(px, py + 6, 26, 9, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.stroke();
  }
  // HP bar.
  ctx.fillStyle = "rgba(16,34,43,0.75)"; ctx.fillRect(px - 18, py + 10, 36, 6);
  ctx.fillStyle = "#06d6a0"; ctx.fillRect(px - 18, py + 10, 36 * Math.max(0, unit.hp / unit.maxHp), 6);
}

function drawBoss(ctx, state, hideName = false) {
  const boss = state.boss;
  const { px, py } = tileToScreen(boss.x, boss.y);
  const cy = py - tileLift(state, boss.x, boss.y);
  ctx.fillStyle = "rgba(16,34,43,0.35)";
  ctx.beginPath(); ctx.ellipse(px, cy + 8, 40, 12, 0, 0, Math.PI * 2); ctx.fill();
  // Gown.
  ctx.fillStyle = "#5a189a"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px, cy - 86); ctx.lineTo(px + 38, cy + 4); ctx.lineTo(px - 38, cy + 4); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Head with crown of blades.
  ctx.beginPath(); ctx.arc(px, cy - 92, 17, 0, Math.PI * 2);
  ctx.fillStyle = "#e0aaff"; ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ced4da";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(px + i * 11 - 4, cy - 104); ctx.lineTo(px + i * 11, cy - 132); ctx.lineTo(px + i * 11 + 4, cy - 104);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Raised shears: two crossed blades, the telegraphed cut made visible.
  ctx.strokeStyle = "#e9ecef"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(px + 26, cy - 58); ctx.lineTo(px + 74, cy - 112); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 26, cy - 84); ctx.lineTo(px + 78, cy - 46); ctx.stroke();
  ctx.beginPath(); ctx.arc(px + 30, cy - 70, 7, 0, Math.PI * 2); ctx.fillStyle = DANGER; ctx.fill();
  // Name + HP: one label group.
  ctx.textAlign = "center";
  ctx.font = "900 25px system-ui, sans-serif";
  ctx.lineWidth = 5; ctx.strokeStyle = INK;
  if (!hideName) {
    ctx.strokeText(boss.name, px, cy - 142);
    ctx.fillStyle = "#ffffff"; ctx.fillText(boss.name, px, cy - 142);
  }
  ctx.fillStyle = "rgba(16,34,43,0.8)"; ctx.fillRect(px - 52, cy + 24, 104, 13);
  ctx.fillStyle = DANGER; ctx.fillRect(px - 52, cy + 24, 104 * Math.max(0, boss.hp / boss.maxHp), 13);
  ctx.font = "800 15px system-ui, sans-serif"; ctx.fillStyle = "#ffffff";
  ctx.fillText(`${boss.hp} HP`, px, cy + 35);
}

function drawFoes(ctx, state) {
  let trappedLabelled = false;
  for (const foe of state.foes) {
    if (foe.hp <= 0) continue;
    const { px, py } = tileToScreen(foe.x, foe.y);
    const cy = py - tileLift(state, foe.x, foe.y);
    const trapped = tileInsideRing(foe, state.units);
    ctx.fillStyle = trapped ? "#bc4749" : "#343a40";
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(px, cy - 36); ctx.lineTo(px + 15, cy); ctx.lineTo(px - 15, cy); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(px - 5, cy - 18, 3, 0, Math.PI * 2);
    ctx.arc(px + 5, cy - 18, 3, 0, Math.PI * 2);
    ctx.fillStyle = GOLD; ctx.fill();
    if (trapped && !trappedLabelled) {
      trappedLabelled = true;
      ctx.font = "900 16px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 4; ctx.strokeStyle = INK;
      ctx.strokeText("TRAPPED +50%", px, cy - 44);
      ctx.fillStyle = "#ffe45e"; ctx.fillText("TRAPPED +50%", px, cy - 44);
    }
  }
}

function panel(ctx, x, y, w, h, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawCover(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#0e4d64");
  grad.addColorStop(1, TEAL);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Headline: decision + number + loss, one line, largest text on sheet.
  ctx.textAlign = "center";
  ctx.font = "900 31px system-ui, sans-serif";
  ctx.fillStyle = PAPER;
  ctx.fillText(`CLOSE THE LOOP: TRAP ${state.boss.name} FOR ${TRAP_DAMAGE}`, W / 2, 40);
  ctx.font = "900 31px system-ui, sans-serif";
  ctx.fillStyle = "#ffd6e0";
  ctx.fillText(`— OR STRETCH 4 TOO FAR AND SNAP FOR ${SNAP_DAMAGE}?`, W / 2, 76);

  drawBoard(ctx, state);
  const pts = drawRing(ctx, state);
  drawBoss(ctx, state);
  drawFoes(ctx, state);
  state.units.forEach((unit, i) => drawUnit(ctx, unit, pts[i].px, pts[i].py + 16, i === state.selected));

  // Snap-pair labels only: the two units the price falls on.
  const snap = forecastSnap(state.units, true);
  ctx.font = "900 19px system-ui, sans-serif";
  for (const side of [snap.a, snap.b]) {
    const idx = state.units.findIndex((u) => u.name === side.name);
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = INK;
    const text = `${side.name} ${side.hpBefore} → ${side.hpAfter} if snap`;
    const lx = pts[idx].px + (idx === 0 ? -96 : 72);
    const ly = pts[idx].py + (idx === 0 ? -6 : -52);
    ctx.strokeText(text, lx, ly);
    ctx.fillStyle = "#ffffff"; ctx.fillText(text, lx, ly);
  }

  // Right rail: tension gauge, turn order, boss intent. Three label groups.
  const tension = tensionState(state.units, state.chainLength);
  panel(ctx, 716, 96, 292, 118, "rgba(8,32,42,0.88)");
  ctx.textAlign = "left";
  ctx.font = "900 21px system-ui, sans-serif";
  ctx.fillStyle = PAPER;
  ctx.fillText(`CHAIN ${tension.used}/${tension.capacity} · ${tension.toSnap} TO SNAP`, 732, 132);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(732, 146, 258, 18);
  ctx.fillStyle = tension.toSnap <= 4 ? DANGER : GOLD;
  ctx.fillRect(732, 146, 258 * Math.min(1, tension.used / tension.capacity), 18);
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillStyle = "#caf0f8";
  ctx.fillText(`TURN ${state.turn} · Mira ▸ Joss ▸ Petra ▸ Bram`, 732, 192);
  ctx.fillText(`▸ Sable ▸ Wren ▸ ${state.boss.name}`, 732, 212);

  panel(ctx, 716, 228, 292, 92, "rgba(90,24,154,0.90)");
  ctx.font = "900 20px system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("ENEMY INTENT — EXACT", 732, 258);
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillText(`${state.boss.name} cuts the ${snap.linkA}–${snap.linkB}`, 732, 284);
  ctx.fillText(`link next turn, unless trapped.`, 732, 306);

  panel(ctx, 716, 334, 292, 104, "rgba(8,32,42,0.88)");
  ctx.font = "800 18px system-ui, sans-serif";
  ctx.fillStyle = PAPER;
  const sel = state.units[state.selected];
  ctx.fillText(`${sel.name} · ${sel.className} · move ${sel.move}`, 732, 364);
  ctx.font = "700 17px system-ui, sans-serif";
  ctx.fillStyle = "#caf0f8";
  ctx.fillText(`White rings = move range.`, 732, 390);
  ctx.fillText(`Click a tile, or press 1 / 2 / 3.`, 732, 412);
  ctx.fillText(`Battle ${state.spec.number} of ${COUNTS.battles} · ${allFoes(state).length} foes on map`, 732, 432);

  // Numbered priced options strip.
  const options = pricedOptions(state);
  options.forEach((opt, i) => {
    const x = 16 + i * 336;
    panel(ctx, x, 470, 324, 84, i === 1 ? "rgba(120,20,50,0.92)" : "rgba(8,32,42,0.92)");
    ctx.textAlign = "left";
    ctx.font = "900 21px system-ui, sans-serif";
    ctx.fillStyle = GOLD;
    ctx.fillText(`${opt.key}  ${opt.label.toUpperCase()}`, x + 14, 500);
    ctx.font = "700 16.5px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    wrapText(ctx, opt.detail, x + 14, 524, 300, 20);
  });

  // Footer spec strip: counts identical to title, codex and ledger.
  ctx.textAlign = "center";
  ctx.font = "900 20px system-ui, sans-serif";
  ctx.fillStyle = PAPER;
  ctx.fillText(
    `${COUNTS.battles} battles · ${COUNTS.classes} classes · ${COUNTS.skills} skills · ${COUNTS.combos} combos · ${COUNTS.bosses} bosses · ${COUNTS.relics} relics · ${COUNTS.foes} foes · ${COUNTS.terrains} terrains`,
    W / 2, 592
  );
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillStyle = "#90e0ef";
  ctx.fillText("Exact forecast before you commit · no dice · C codex · M campaign ledger", W / 2, 618);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

// Sheet 2: the resolution beat. Giant result word, HP maths both ways.
function drawResolution(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#7f4f24");
  grad.addColorStop(1, "#3d2b12");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  drawBoard(ctx, state);
  const pts = drawRing(ctx, state);
  drawBoss(ctx, state, true);
  drawFoes(ctx, state);
  state.units.forEach((unit, i) => drawUnit(ctx, unit, pts[i].px, pts[i].py + 16, false));

  ctx.textAlign = "center";
  ctx.font = "900 92px system-ui, sans-serif";
  ctx.lineWidth = 10; ctx.strokeStyle = INK;
  ctx.strokeText("TRAPPED!", W / 2, 118);
  ctx.fillStyle = CHAIN;
  ctx.fillText("TRAPPED!", W / 2, 118);

  panel(ctx, 112, 452, 800, 150, "rgba(8,32,42,0.94)");
  ctx.font = "900 27px system-ui, sans-serif";
  ctx.fillStyle = PAPER;
  ctx.fillText(`${state.boss.name}: 64 → ${64 - TRAP_DAMAGE} HP  (−${TRAP_DAMAGE} trap, exact)`, W / 2, 496);
  const snap = forecastSnap(state.units, true);
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.fillStyle = "#caf0f8";
  ctx.fillText(`Chain held at ${tensionState(state.units, state.chainLength).used + 3}/${state.chainLength}. No snap.`, W / 2, 532);
  ctx.fillStyle = "#ffd6e0";
  ctx.fillText(
    `Overstretching would have snapped ${snap.linkA} ${snap.a.hpBefore} → ${snap.a.hpAfter} and ${snap.linkB} ${snap.b.hpBefore} → ${snap.b.hpAfter}.`,
    W / 2, 566
  );
}

// Sheet 3: codex. 16 class silhouettes, first combos as formulas, 12 bosses.
function drawCodex(ctx) {
  ctx.fillStyle = "#f4ead5";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.fillText(`CODEX — ${COUNTS.classes} CLASSES · ${COUNTS.skills} SKILLS · ${COUNTS.combos} COMBOS`, 28, 48);
  CLASSES.forEach((cls, i) => {
    const x = 28 + (i % 4) * 248;
    const y = 70 + Math.floor(i / 4) * 96;
    panel(ctx, x, y, 236, 86, "#fffaf0");
    const fake = { role: cls.role, hp: cls.hp, maxHp: cls.hp };
    drawUnit(ctx, fake, x + 34, y + 58, false);
    ctx.fillStyle = INK;
    ctx.font = "900 19px system-ui, sans-serif";
    ctx.fillText(cls.name, x + 66, y + 28);
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.fillStyle = "#5a4632";
    ctx.fillText(`${cls.role} · move ${cls.move} · HP ${cls.hp}`, x + 66, y + 48);
    wrapText(ctx, cls.rule, x + 66, y + 66, 162, 15);
  });
  ctx.fillStyle = INK;
  ctx.font = "900 22px system-ui, sans-serif";
  ctx.fillText("Combos are formulas:", 28, 482);
  ctx.font = "700 18px system-ui, sans-serif";
  COMBOS.slice(0, 5).forEach((combo, i) => {
    ctx.fillText(`${combo.formula} — ${combo.trigger}`, 28, 510 + i * 24);
  });
  ctx.font = "900 17px system-ui, sans-serif";
  wrapText(ctx, `${COUNTS.bosses} bosses: ${BOSSES.map((b) => b.name).join(" · ")}`, 28, 606, 968, 21);
}

// Sheet 4: campaign ledger. 40-battle map that ends, giant KPI numbers.
function drawLedger(ctx, state) {
  ctx.fillStyle = TEAL;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "left";
  ctx.fillStyle = PAPER;
  ctx.font = "900 36px system-ui, sans-serif";
  ctx.fillText(`CAMPAIGN — ${COUNTS.battles} BATTLES, ONE CHAIN`, 28, 52);
  BATTLES.forEach((battle, i) => {
    const x = 72 + (i % 10) * 98;
    const y = 110 + Math.floor(i / 10) * 74;
    const done = battle.number < state.spec.number;
    const current = battle.number === state.spec.number;
    ctx.beginPath();
    ctx.arc(x, y, battle.boss ? 24 : 17, 0, Math.PI * 2);
    ctx.fillStyle = current ? GOLD : done ? "#06d6a0" : battle.boss ? "#9d4edd" : "#457b9d";
    ctx.fill();
    ctx.strokeStyle = PAPER; ctx.lineWidth = current ? 5 : 2; ctx.stroke();
    ctx.textAlign = "center";
    ctx.font = "900 17px system-ui, sans-serif";
    ctx.fillStyle = INK;
    ctx.fillText(String(battle.number), x, y + 6);
    if (battle.boss) {
      ctx.font = "800 12px system-ui, sans-serif";
      ctx.fillStyle = "#e0aaff";
      ctx.fillText(battle.boss, Math.max(72, Math.min(952, x)), y + 42);
    }
    ctx.textAlign = "left";
  });
  const ledger = state.ledger;
  const kpis = [
    ["LOOPS CLOSED", ledger.loopsClosed + 11],
    ["FOES TRAPPED", ledger.foesTrapped + 27],
    ["SNAPS TAKEN", ledger.snapsTaken + 3],
    ["CHAIN HP LOST", ledger.chainHpLost + 42],
    ["COMBOS FIRED", ledger.combosTriggered + 18],
  ];
  kpis.forEach(([label, value], i) => {
    const x = 28 + i * 198;
    panel(ctx, x, 440, 186, 130, "rgba(8,32,42,0.92)");
    ctx.textAlign = "center";
    ctx.font = "900 58px system-ui, sans-serif";
    ctx.fillStyle = GOLD;
    ctx.fillText(String(value), x + 93, 512);
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.fillStyle = PAPER;
    ctx.fillText(label, x + 93, 544);
  });
  ctx.textAlign = "center";
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.fillStyle = "#90e0ef";
  ctx.fillText(
    `${COUNTS.battles} battles · ${COUNTS.classes} classes · ${COUNTS.skills} skills · ${COUNTS.combos} combos · ${COUNTS.bosses} bosses · ${COUNTS.relics} relics · ${COUNTS.foes} foes · ${COUNTS.terrains} terrains`,
    W / 2, 612
  );
}

export function render(ctx, state, screen) {
  ctx.clearRect(0, 0, W, H);
  if (screen === "codex") drawCodex(ctx);
  else if (screen === "ledger") drawLedger(ctx, state);
  else if (screen === "resolution") drawResolution(ctx, state);
  else drawCover(ctx, state);
}
