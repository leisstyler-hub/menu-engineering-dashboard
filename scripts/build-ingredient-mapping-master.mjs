import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import XLSX from "xlsx";
import { indexWorkbookDrilldown } from "../api/_lib/transferRecipeDrilldown.js";
import GRAPH from "../src/data/allMenusWpAnalysis.json" with { type: "json" };
import { parseReferenceQuantity } from "../src/features/transfer-tool/ingredientTransferContract.js";

const referencePath = process.env.TRANSFER_MASTER_WORKBOOK || "public/resources/Transfer Master Resource 12.18.xlsx";
const recipePath = "public/resources/Ingredient_Costing_9.19.26.xlsx";
const outputPath = "api/data/ingredientMappingMaster.json";
const hash = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const clean = value => String(value ?? "").trim().replace(/^'/, "");
if (process.argv.includes("--check") && !process.env.TRANSFER_MASTER_WORKBOOK && !existsSync(referencePath)) {
  // Raw workbooks are private; CI validates the checked-in server-side projection.
  const {resource, references, recipes, drilldown} = JSON.parse(readFileSync(outputPath, "utf8"));
  if (!/^[a-f0-9]{64}$/.test(resource?.sha256) || !references?.length || !Object.keys(recipes || {}).length || !drilldown) throw new Error("Missing ingredient mapping projection or provenance.");
  console.log("Validated checked-in mapping; set TRANSFER_MASTER_WORKBOOK for exact source comparison.");
  process.exit(0);
}
const ref = XLSX.readFile(referencePath);
const expected = ["MRN", "Ingredient Name", "Assigned G/L Code", "Quantity", "Ingredient Cost ($)"];
const values = XLSX.utils.sheet_to_json(ref.Sheets.Ingredients, { header: 1, defval: null });
if (JSON.stringify(values[0].slice(0, 5).map(clean)) !== JSON.stringify(expected)) throw new Error("Transfer Master Resource headers changed; review the source schema.");
const references = values.slice(1).map((row, i) => ({ mrn: clean(row[0]), name: clean(row[1]), gl: clean(row[2]), amount: clean(row[3]), cost: typeof row[4] === "number" ? row[4] : null, sourceRow: i + 2 })).filter(row => row.mrn);
// Recipe quantities remain recipe evidence; NONE of this older workbook's prices
// or G/L assignments are imported into the new costing contract.
const book = XLSX.readFile(recipePath);
const recipes = {};
const nested = new Map();
for (const sheet of book.SheetNames.filter(name => name !== "_Source Map")) {
  const rows = XLSX.utils.sheet_to_json(book.Sheets[sheet], { defval: "", raw: false });
  for (const [index, row] of rows.entries()) {
    const mrn = clean(row["Recipe MRN"]);
    if (!mrn) continue;
    const recipe = recipes[mrn] ||= { name: clean(row["Recipe Name"]), portion: clean(row["Recipe Portion Size"]), ingredients: [], edges: [] };
    if (clean(row["AP/EP/Rec"]) === "REC") {
      // The ingredient report repeats the immediate subrecipe call once per
      // descendant ingredient. Reconstruct that edge once, then recurse into
      // its own unmerged ingredient rows. Graph edges below take precedence.
      if (Number(row.Level) === 2 && clean(row["Item MRN"])) {
        const links = nested.get(mrn) || new Map();
        const edge = { mrn: clean(row["Item MRN"]), name: clean(row["Item Name"]), amount: clean(row["Ingredient Amount"]), parentYield: parseReferenceQuantity(`${row["Recipe Yield"]} each`)?.quantity ?? null };
        links.set(JSON.stringify(edge), edge);
        nested.set(mrn, links);
      }
      continue;
    }
    if (!/^(AP|EP)$/i.test(clean(row["AP/EP/Rec"]))) continue;
    const amount = parseReferenceQuantity(row["Ingredient Amount"]);
    recipe.ingredients.push({ mrn: clean(row["Ingredient MRN"]), name: clean(row["Ingredient Name"]), amount: clean(row["Ingredient Amount"]), quantity: amount?.quantity ?? null, unit: amount?.unit || "", yield: parseReferenceQuantity(`${row["Recipe Yield"]} each`)?.quantity ?? null, sourceSheet: sheet, sourceRow: index + 2 });
  }
}
for (const [mrn, links] of nested) if (!recipes[mrn].edges.length) {
  recipes[mrn].edges = [...links.values()];
  recipes[mrn].occurrenceReview = "Flattened recipe report cannot prove distinct identical subrecipe occurrences; authoritative recipe occurrence IDs required";
}
const byId = new Map(GRAPH.recipes.map(r => [r.id, r]));
const graphEdgeCounts = new Map();
const graphVariants = new Map();
for (const node of GRAPH.recipes) {
  const recipe = recipes[node.mrn] ||= { name: node.name, portion: node.portion, ingredients: [], edges: [] };
  const variants = graphVariants.get(node.mrn) || new Set();
  variants.add(JSON.stringify([node.portion, node.batchServings, (node.components || []).map(edge => [edge.mrn, edge.quantity])]));
  graphVariants.set(node.mrn, variants);
  if (node.components?.length > (graphEdgeCounts.get(node.mrn) || 0)) {
    graphEdgeCounts.set(node.mrn, node.components.length);
    recipe.batchServings = node.batchServings;
    recipe.portion = node.portion;
    recipe.edges = node.components.map(edge => ({ mrn: String(byId.get(edge.childId)?.mrn || edge.mrn || ""), name: edge.name, amount: edge.quantity, sourceId: edge.childId }));
    delete recipe.occurrenceReview;
  }
}
for (const [mrn, variants] of graphVariants) if (variants.size > 1) recipes[mrn].sourceReview = "Competing recipe portion/yield/edge variants share this MRN; verify the current metadata revision";
const drilldown = indexWorkbookDrilldown(XLSX.utils.sheet_to_json(ref.Sheets["Recipe Drilldown"], { header: 1, defval: "", raw: false }),
  XLSX.utils.sheet_to_json(ref.Sheets["Recipe Index"], { header: 1, defval: "", raw: false }));
const payload = { drilldown, resource: { title: "Transfer Master Resource 12.18", file: "Transfer Master Resource 12.18.xlsx", sha256: hash(referencePath), sheet: "Ingredients" }, recipeSource: { file: recipePath, sha256: hash(recipePath), graphSha256: GRAPH.sourceSha256, authority: "Platform recipe membership and quantities take precedence; transfer resource fills price/mapping gaps only" }, references, recipes };
const output = `${JSON.stringify(payload)}\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(outputPath, "utf8").replace(/\r\n/g, "\n") !== output) throw new Error("Ingredient Mapping Master projection is stale.");
} else writeFileSync(outputPath, output);
console.log(JSON.stringify({ references: references.length, recipes: Object.keys(recipes).length, bytes: output.length, sourceSha256: payload.resource.sha256 }));
