// Counts audit: every number in the title must equal a real data-table row
// count, and every row must carry its own rule line. Run before bundling:
//   node tools/counts-audit.mjs
import { BATTLES, BOSSES, CLASSES, COMBOS, COUNTS, FOES, RELICS, SKILLS, TERRAINS, TITLE } from "../game/src/data-tables.js";

const claimed = { battles: 40, classes: 16, skills: 80, combos: 60, bosses: 12, relics: 36, foes: 24, terrains: 18 };
let failed = 0;
for (const [key, want] of Object.entries(claimed)) {
  const got = COUNTS[key];
  const ok = got === want && TITLE.includes(`${want} ${key}`);
  console.log(`${ok ? "OK " : "FAIL"} ${key}: title claims ${want}, data table has ${got}`);
  if (!ok) failed++;
}
const ruleChecks = [
  ["classes", CLASSES, (r) => r.rule && r.skills.length === 5],
  ["skills", SKILLS, (r) => r.rule && r.power > 0],
  ["combos", COMBOS, (r) => r.formula && r.trigger],
  ["bosses", BOSSES, (r) => r.rule && r.hp > 0],
  ["relics", RELICS, (r) => r.rule],
  ["foes", FOES, (r) => r.rule && r.hp > 0],
  ["terrains", TERRAINS, (r) => r.pill.split(" ").length <= 3],
  ["battles", BATTLES, (r) => r.name && r.foeCount > 0],
];
for (const [name, rows, check] of ruleChecks) {
  const bad = rows.filter((r) => !check(r)).length;
  console.log(`${bad === 0 ? "OK " : "FAIL"} ${name}: ${rows.length} rows, ${bad} missing a rule line`);
  if (bad) failed++;
}
console.log(failed === 0 ? "COUNTS AUDIT PASS" : `COUNTS AUDIT FAIL (${failed})`);
process.exit(failed === 0 ? 0 : 1);
