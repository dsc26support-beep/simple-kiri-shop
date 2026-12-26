#!/usr/bin/env node
/**
 * Publishes the marketplace category taxonomy as a static JSON file that
 * OTHER apps can read - above all the standalone Mwakete POS
 * (mwakete-pos.web.app), which tags each POS product with a marketplace
 * category so items map cleanly onto what shoppers browse.
 *
 * ONE SOURCE OF TRUTH
 * -------------------
 * The list lives in exactly one place: the CATEGORIES array in
 * assets/js/helpers.js. categories.html (via categories.js), the browse rail
 * and the seller upload form (owner-products.js fillCategoryOptions) all read
 * it through activeCategories(). This tool does NOT introduce a second copy -
 * it DERIVES a published artifact from that same array, exactly as
 * activeCategories() would return it (active only, ordered by `order`). Edit
 * the list in helpers.js, run `npm run build`, and this file is regenerated.
 *
 * The output is deterministic (no timestamps), so `build:check` can verify the
 * committed copy still matches the source and fail CI if someone edits
 * helpers.js without rebuilding - the same guard every other built file gets.
 *
 * The backend keeps its own CATEGORY_IDS (apps-script/Products.gs) because
 * Apps Script cannot load helpers.js; that list is validated for consistency
 * by tests/test-marketplace-categories.js.
 *
 *   node tools/build-categories.js          write assets/data/marketplace-categories.json
 *   node tools/build-categories.js --check  exit 1 if it is stale
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CHECK = process.argv.includes("--check");
const SRC = "assets/js/helpers.js";
const DEST = "assets/data/marketplace-categories.json";

// Pull the two declarations we need straight out of the source text and
// evaluate just those - rather than running the whole browser module, which
// reaches for `document` and other globals that do not exist in Node. The
// closing `];` of each array is the first one after the `const NAME = [`,
// because the inner `types: [...]` arrays are each closed by `]` followed by a
// space or brace, never by `];`.
function extractArrayLiteral(src, name) {
  const re = new RegExp("const " + name + " = (\\[[\\s\\S]*?\\];)");
  const m = src.match(re);
  if (!m)
    throw new Error("Could not find `const " + name + " = [...]` in " + SRC);
  return m[1];
}

function readCategories() {
  const src = fs.readFileSync(path.join(ROOT, SRC), "utf8");
  const allTypesLit = extractArrayLiteral(src, "ALL_TYPES");
  const categoriesLit = extractArrayLiteral(src, "CATEGORIES");
  // CATEGORIES references ALL_TYPES by name, so define it first, then return
  // the evaluated array. Comments inside the literal are fine here.
  const build = new Function(
    "const ALL_TYPES = " + allTypesLit + ";\n return " + categoriesLit + ";",
  );
  return build();
}

function buildPayload() {
  const categories = readCategories()
    .filter((c) => c.active)
    .sort((a, b) => a.order - b.order)
    .map((c) => ({
      id: c.id,
      label: c.label,
      order: c.order,
      popular: !!c.popular,
      types: c.types.slice(),
    }));
  return {
    source:
      "mwakete.com marketplace category taxonomy - generated from assets/js/helpers.js (CATEGORIES). Do not edit by hand.",
    schema: 1,
    categories: categories,
  };
}

const built = JSON.stringify(buildPayload(), null, 2) + "\n";
const destPath = path.join(ROOT, DEST);
const existing = fs.existsSync(destPath)
  ? fs.readFileSync(destPath, "utf8")
  : null;

if (existing === built) {
  if (CHECK) console.log(DEST + " matches " + SRC + ".");
} else if (CHECK) {
  console.error(DEST + " is out of date. Run `npm run build`.");
  process.exit(1);
} else {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, built);
  console.log("  built " + DEST);
}
