// Copies the shared importer and analytics into the skill, so the skill and the web app give the same numbers.
// `node tools/sync-skill-lib.mjs --check` exits 1 if the copies differ (used by npm test).
import fs from "node:fs";
import path from "node:path";

export const SHARED = ["csv.js", "core.js", "xlsx.js", "knowledge.js"];
const dest = path.resolve("skill/finops-desk/scripts/lib");
const check = process.argv.includes("--check");
const stale = [];
fs.mkdirSync(dest, { recursive: true });
for (const f of SHARED) {
  const src = fs.readFileSync(path.resolve("lib", f), "utf8"), target = path.join(dest, f);
  if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === src) continue;
  if (check) stale.push(f); else fs.writeFileSync(target, src);
}
if (check && stale.length) { console.error(`skill/finops-desk/scripts/lib is out of date (${stale.join(", ")}). Run: npm run sync:skill`); process.exit(1); }
if (!check) console.log(`Synced ${SHARED.join(", ")} into ${path.relative(".", dest)}`);
