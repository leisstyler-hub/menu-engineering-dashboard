// Prepare only an ignored, private catalog from the verified private recipe pack.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const path = "src/features/commissary-ordering/baltiPilotCatalog.js";
const root = fileURLToPath(new URL("../", import.meta.url));
execFileSync(process.env.GIT_EXECUTABLE || "git", ["check-ignore", "--quiet", "--", path], { cwd: root });
const catalog = new URL("../" + path, import.meta.url);
const original = readFileSync(catalog, "utf8");
const { BALTI_PILOT_PREP } = await import(catalog);
const { recipes } = JSON.parse(readFileSync(new URL("../api/data/baltiPilotQuantityPack.json", import.meta.url), "utf8"));
const portions = Object.create(null);
const mrns = [...new Set(Object.values(BALTI_PILOT_PREP).flat()
  .filter(({ unit }) => unit === "portion").map(({ mrn }) => mrn))].sort();
if (mrns.length === 0) throw new Error("No Pilot serving volumes to verify");
for (const mrn of mrns) {
  const matches = recipes.filter((recipe) => recipe.mrn === mrn);
  const match = matches.length === 1 && String(matches[0].portion).trim().match(/^(\d+(?:\.\d+)?)(?:\/(\d+))?\s+cups?$/i);
  const cups = match && Number(match[1]) / (match[2] ? Number(match[2]) : 1);
  if (!(cups > 0 && Number.isFinite(cups))) throw new Error("Missing or ambiguous Pilot serving volume");
  portions[mrn] = cups;
}
const marker = "// Generated Pilot prep serving volumes: private recipe-pack projection";
const prior = original.indexOf(marker);
const text = (prior >= 0 ? original.slice(0, prior) : original).trimEnd() + "\n\n" + marker
  + "\nexport const BALTI_PILOT_PREP_PORTION_CUPS = Object.freeze("
  + JSON.stringify(portions) + ");\n";
if (text !== original) writeFileSync(catalog, text);
console.log("Verified " + mrns.length + " private Pilot serving volumes.");
