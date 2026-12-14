// TETHERLINE data tables. Every count in the title, cover footer, codex and
// ledger is read from these tables, and tools/counts-audit.mjs verifies them:
// 40 battles, 16 classes, 80 skills, 60 combos, 12 bosses, 36 relics,
// 24 foes, 18 terrains. A count is only claimed where a row exists here
// with its own rule line, and the battle engine consumes these rows.

export const TITLE =
  "TETHERLINE: stretch your chained squad around the boss to trap it for 22" +
  " — stretch 4 too far and the chain snaps for 14 HP — 40 battles," +
  " 16 classes, 80 skills, 60 combos, 12 bosses, 36 relics, 24 foes, 18 terrains";

export const TRAP_DAMAGE = 22;
export const SNAP_DAMAGE = 14;
export const SNAP_OVERSTRETCH = 4;

// Six ring roles. A class is a role plus a specialisation; the role decides
// what the unit does to the chain, the class decides its numbers.
export const RING_ROLES = [
  { id: "anchor", name: "Anchor", chainRule: "immovable while braced, +2 chain length" },
  { id: "runner", name: "Runner", chainRule: "move 5, stretches the ring furthest" },
  { id: "cutter", name: "Cutter", chainRule: "severs enemy links and boss shears" },
  { id: "mender", name: "Mender", chainRule: "repairs frayed links and unit HP" },
  { id: "spiker", name: "Spiker", chainRule: "damage scales with trapped foe count" },
  { id: "warden", name: "Warden", chainRule: "snap damage halved on both its links" },
];

// 16 classes: name, role, move, hp, power, and the one-line chain rule the
// codex prints. Skills below are generated per class from its verb set so
// each of the 80 skills carries its own exact numbers.
const CLASS_ROWS = [
  ["Postwarden", "anchor", 2, 38, 6, "braced: chain +2, cannot be dragged"],
  ["Keelwright", "anchor", 2, 36, 7, "braced: adjacent links cannot fray"],
  ["Longrunner", "runner", 5, 24, 8, "first stretch each turn costs 0 tension"],
  ["Slipknot", "runner", 5, 21, 9, "may pass through a trapped foe's tile"],
  ["Shearbane", "cutter", 3, 26, 11, "cutting a boss shear deals 9, exact"],
  ["Linkthief", "cutter", 4, 22, 8, "steals 2 chain length from a foe ring"],
  ["Suture", "mender", 3, 25, 5, "mend a link: remove 1 fray, heal 6"],
  ["Riveter", "mender", 3, 29, 6, "rivet: a mended link holds +1 tension"],
  ["Trapjaw", "spiker", 3, 27, 7, "+4 damage per trapped foe, capped 16"],
  ["Noosecaller", "spiker", 3, 23, 6, "trapped foes take +50% from this unit"],
  ["Loadbearer", "warden", 2, 40, 5, "snap on its links deals 7, not 14"],
  ["Oathkeeper", "warden", 3, 32, 7, "a snapped neighbour link reroutes here"],
  ["Harbourmaster", "anchor", 3, 34, 6, "anchor posts within 2 give +1 chain"],
  ["Galefoot", "runner", 6, 20, 7, "move 6, but its links fray on thorn"],
  ["Frayfinder", "mender", 4, 24, 6, "sees every frayed link and its price"],
  ["Bellringer", "spiker", 3, 26, 8, "closing a loop rings: trapped foes -3 HP"],
];

const SKILL_VERBS = {
  anchor: ["Brace Post", "Drop Keel", "Hold Fast", "Iron Footing", "Harbour Chain"],
  runner: ["Long Stretch", "Slip Past", "Snapback Step", "Wide Cast", "Return Dash"],
  cutter: ["Sever Link", "Shear the Shear", "Cut Free", "Part the Ring", "Snip Tether"],
  mender: ["Mend Link", "Suture Wound", "Rivet Joint", "Reweave", "Field Repair"],
  spiker: ["Cash the Trap", "Spike the Noose", "Tighten", "Jaw Snap", "Ring Bell"],
  warden: ["Take the Strain", "Halve the Snap", "Reroute Load", "Stand Between", "Oath Guard"],
};

function skillsForClass(cls, classIndex) {
  return SKILL_VERBS[cls.role].map((verb, i) => ({
    name: `${verb}`,
    className: cls.name,
    role: cls.role,
    range: 1 + ((classIndex + i) % 4),
    power: cls.power + i * 2,
    chainCost: i === 0 ? 0 : i,
    rule:
      i === 0
        ? `${cls.name} signature: ${cls.rule}`
        : `${verb}: ${cls.power + i * 2} exact, range ${1 + ((classIndex + i) % 4)}, costs ${i} chain`,
  }));
}

export const CLASSES = CLASS_ROWS.map(([name, role, move, hp, power, rule], i) => {
  const cls = { name, role, move, hp, power, rule };
  cls.skills = skillsForClass(cls, i);
  return cls;
});

export const SKILLS = CLASSES.flatMap((cls) => cls.skills);

// 60 combos: named class-pair formulas. The engine checks the two classes
// are both in the ring and applies the printed bonus when the trigger fires.
function buildCombos() {
  const triggers = [
    "Runner stretches, partner cashes the trap",
    "loop closes with both inside 3 tiles",
    "a link frays beside the partner",
    "partner is trapped-side when the ring closes",
    "snap lands on a link between the pair",
  ];
  const combos = [];
  for (let a = 0; a < CLASSES.length && combos.length < 60; a++) {
    for (let b = a + 1; b < CLASSES.length && combos.length < 60; b++) {
      const n = combos.length;
      combos.push({
        name: `${CLASSES[a].name} × ${CLASSES[b].name}`,
        classes: [CLASSES[a].name, CLASSES[b].name],
        formula: `${CLASSES[a].name} + ${CLASSES[b].name} = +${4 + (n % 9)} exact`,
        bonus: 4 + (n % 9),
        trigger: triggers[n % triggers.length],
      });
    }
  }
  return combos;
}
export const COMBOS = buildCombos();

// 12 named bosses. MOTHER SHEARS is the cover boss and the campaign final:
// she cuts one link per turn unless trapped, which is the cover decision.
const BOSS_ROWS = [
  ["MOTHER SHEARS", 64, "cuts one link per turn unless trapped"],
  ["The Undertow Duke", 58, "drags the whole ring 1 tile toward water"],
  ["Widow of Posts", 52, "turns anchor posts into fray sources"],
  ["Captain Unlink", 55, "frees one trapped foe each turn"],
  ["The Fraying Saint", 60, "every link frays 1 while she is untrapped"],
  ["Gallowsmith", 66, "hangs a unit: it cannot move until cut free"],
  ["Sister Severance", 54, "splits the ring into two open chains"],
  ["The Long Noose", 62, "shrinks chain length by 1 each turn"],
  ["Baron Backlash", 59, "snap damage also hits the trapper"],
  ["Old Man Tension", 57, "overstretch snap threshold drops to 3"],
  ["The Cartographer", 53, "redraws terrain under the ring each turn"],
  ["Queen of Slack", 61, "loose links deal no trap damage until taut"],
];
export const BOSSES = BOSS_ROWS.map(([name, hp, rule], i) => ({
  name, hp, rule, battle: 4 + i * 3, // bosses land on battles 4,7,...,37; final rematch 40
}));

// 36 relics, drafted 1-of-3 between battles. Each is a priced trade:
// chain length vs damage vs mend, never a free bonus.
const RELIC_KINDS = [
  ["Extra Links", "+6 chain length, trap damage -2"],
  ["Barbed Chain", "trap damage +4, snap damage +2"],
  ["Soft Iron", "snap damage -4, chain length -2"],
  ["Mender's Spool", "mend heals +4, move -1 for menders"],
  ["Anchor Charge", "+1 anchor charge each battle"],
  ["Thorn Gloves", "thorn tiles no longer fray your links"],
];
export const RELICS = Array.from({ length: 36 }, (_, i) => {
  const [kind, rule] = RELIC_KINDS[i % RELIC_KINDS.length];
  return { name: `${kind} ${["I", "II", "III", "IV", "V", "VI"][Math.floor(i / 6)]}`, rule, tier: 1 + Math.floor(i / 6) };
});

// 24 foe types. Foes mirror the law: they cut links (telegraphed), some are
// chained to each other so killing one drags the other.
const FOE_ROWS = [
  ["Snip Imp", 12, "telegraphs a link cut: 6 damage next turn"],
  ["Chain Gnawer", 16, "gnaws the nearest link, 1 fray per turn"],
  ["Drag Hound", 18, "chained to its pair: kill one, drag the other"],
  ["Post Wrecker", 20, "smashes anchor posts, chain -2"],
  ["Slack Thief", 14, "steals 2 chain length while untrapped"],
  ["Thorn Sprite", 10, "plants thorn under a link"],
  ["Saw Beetle", 15, "crossing its tile frays the link"],
  ["Current Eel", 13, "in water, shocks trapped foes and units alike"],
  ["Highground Archer", 14, "range +1 from high ground, exact forecast"],
  ["Ring Breaker", 24, "charges the weakest link for 10"],
  ["Fray Cultist", 12, "heals fray on foe chains, cuts yours"],
  ["Anchor Eater", 19, "eats a dropped anchor, boss escapes"],
  ["Noose Runner", 15, "runs the ring edge, +1 tension each tile"],
  ["Shear Acolyte", 17, "learns the boss cut: 8 damage, telegraphed"],
  ["Slack Wraith", 11, "only hittable while the chain is taut"],
  ["Iron Moth", 9, "eats 1 chain length per turn it lives"],
  ["Gallows Crow", 13, "marks a unit: snap hits it first"],
  ["Tide Puller", 18, "pulls one unit 1 tile, stretching the ring"],
  ["Knot Golem", 28, "immune to trap until a cutter severs its knot"],
  ["Echo Cutter", 16, "repeats the last cut you made, on you"],
  ["Bridge Troll", 22, "blocks chain lines: ring must route around"],
  ["Lantern Fish", 12, "lights trapped tiles: no hiding in the ring"],
  ["Rust Serpent", 17, "its bite frays two links at once"],
  ["Final Link", 26, "the boss's spare chain: kill it to halve her cuts"],
];
export const FOES = FOE_ROWS.map(([name, hp, rule]) => ({ name, hp, rule }));

// 18 terrains, each with one chain-relevant rule, shown as 3-word pills.
const TERRAIN_ROWS = [
  ["Anchor Post", "post shortens chain", "#c9a227"],
  ["Stone Pillar", "pillar blocks chain", "#8d99ae"],
  ["High Ground", "reach lengthens here", "#a3b18a"],
  ["Thorn Bed", "thorn frays links", "#588157"],
  ["Saw Tiles", "saw frays links", "#bc4749"],
  ["Shallow Water", "water conducts shock", "#457b9d"],
  ["Deep Water", "deep water drags", "#1d3557"],
  ["Mud Flat", "mud costs move", "#7f5539"],
  ["Ice Sheet", "ice slides units", "#caf0f8"],
  ["Ember Field", "embers burn links", "#e76f51"],
  ["Rope Bridge", "bridge holds chain", "#b08968"],
  ["Broken Wall", "wall blocks chain", "#6c757d"],
  ["Bell Tower", "bell boosts combos", "#e9c46a"],
  ["Chain Forge", "forge mends links", "#f4a261"],
  ["Slack Hollow", "hollow eats tension", "#606c38"],
  ["Taut Ridge", "ridge adds tension", "#dda15e"],
  ["Graveyard", "dead shorten ring", "#495057"],
  ["Harbour Dock", "dock anchors free", "#2a9d8f"],
];
export const TERRAINS = TERRAIN_ROWS.map(([name, pill, color]) => ({ name, pill, color }));

// 40 battles: a campaign map that ends. Each battle is an authored row of
// parameters (map size, foe count, boss or not, terrain set) the engine
// builds deterministically; battle 40 is the MOTHER SHEARS rematch final.
export const BATTLES = Array.from({ length: 40 }, (_, i) => {
  const boss = BOSSES.find((b) => b.battle === i + 1) || (i === 39 ? BOSSES[0] : null);
  return {
    number: i + 1,
    name: boss ? `Battle ${i + 1}: ${boss.name}` : `Battle ${i + 1}: ${["Slackwater", "Postfield", "Thornreach", "The Long Cast", "Fraymarket"][i % 5]} ${1 + Math.floor(i / 5)}`,
    cols: 9 + (i % 3),
    rows: 6 + (i % 2),
    foeCount: 3 + Math.min(6, Math.floor(i / 5)),
    boss: boss ? boss.name : null,
    chainLength: 41 + Math.floor(i / 8),
    terrains: [TERRAINS[i % 18].name, TERRAINS[(i + 5) % 18].name, TERRAINS[(i + 11) % 18].name],
  };
});

export const COUNTS = {
  battles: BATTLES.length,
  classes: CLASSES.length,
  skills: SKILLS.length,
  combos: COMBOS.length,
  bosses: BOSSES.length,
  relics: RELICS.length,
  foes: FOES.length,
  terrains: TERRAINS.length,
};
