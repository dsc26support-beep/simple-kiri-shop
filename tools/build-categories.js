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

// Read the CATEGORIES array out of helpers.js by PARSING its text - never by
// executing any of it (no eval / new Function, which also keeps CodeQL clean).
// Each entry is a one-line object literal; `types: ALL_TYPES` is expanded from
// the ALL_TYPES declaration. The closing `];` of each array is the first one
// after `NAME = [`, because the inner `types: [...]` arrays close with `]`
// followed by a space or brace, never `];`.
function matchListText(src, name) {
  const m = src.match(
    new RegExp("(?:const|var) " + name + " = (\\[[\\s\\S]*?\\];)"),
  );
  if (!m) throw new Error("Could not find `" + name + " = [...]` in " + SRC);
  return m[1];
}

function quotedStrings(text) {
  const out = [];
  const re = /'([^']*)'|"([^"]*)"/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push(m[1] !== undefined ? m[1] : m[2]);
  }
  return out;
}

function readCategories() {
  const src = fs.readFileSync(path.join(ROOT, SRC), "utf8");
  const allTypes = quotedStrings(matchListText(src, "ALL_TYPES"));
  const out = [];
  for (const line of matchListText(src, "CATEGORIES").split("\n")) {
    if (line.trim().charAt(0) !== "{") continue; // skip comment and bracket lines
    const id = /\bid:\s*'([^']*)'/.exec(line);
    const label = /\blabel:\s*'([^']*)'/.exec(line);
    if (!id || !label) continue;
    const order = /\border:\s*(\d+)/.exec(line);
    const popular = /\bpopular:\s*(true|false)/.exec(line);
    const active = /\bactive:\s*(true|false)/.exec(line);
    const typesM = /\btypes:\s*(ALL_TYPES|\[[^\]]*\])/.exec(line);
    out.push({
      id: id[1],
      label: label[1],
      order: order ? Number(order[1]) : 999,
      popular: popular ? popular[1] === "true" : false,
      active: active ? active[1] === "true" : false,
      types: !typesM
        ? []
        : typesM[1] === "ALL_TYPES"
          ? allTypes.slice()
          : quotedStrings(typesM[1]),
    });
  }
  return out;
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
// Read the current file directly and treat not-found as absent, rather than
// fs.existsSync() then fs.readFileSync() (a check-then-use the scanner flags
// as a file race).
let existing = null;
try {
  existing = fs.readFileSync(destPath, "utf8");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}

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
