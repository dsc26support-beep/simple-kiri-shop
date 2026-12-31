/**
 * Guard: Firebase Dynamic Links stop on 11 January 2027 and Mwakete does not
 * use them. This fails if one enters the code. The plan itself may name them:
 * docs/FIREBASE-DYNAMIC-LINKS-MIGRATION-PLAN.md.
 */
const { execFileSync } = require("child_process");
const root = require("path").join(__dirname, "..");
const TERMS =
  "dynamicLink|firebasedynamiclinks|firebase-dynamic-links|shortDynamicLink|buildShortLink|\\.page\\.link|app\\.goo\\.gl";
// These name the terms in order to refuse them.
const ALLOWED = [
  "docs/FIREBASE-DYNAMIC-LINKS-MIGRATION-PLAN.md",
  "tests/test-no-dynamic-links.js",
  "tests/test-notification-links.js",
];

const search = (args) => {
  try {
    return execFileSync(
      "git",
      ["grep", "--untracked", "-l", "-i", "-E"].concat(args),
      { cwd: root },
    )
      .toString()
      .split("\n")
      .filter(Boolean);
  } catch (e) {
    if (e.status === 1) return []; // git grep: nothing found
    throw e;
  }
};
const works =
  search([TERMS, "--", "tests/test-no-dynamic-links.js"]).length === 1; // the search itself finds something
const found = search([TERMS]).filter((f) => ALLOWED.indexOf(f) === -1);
console.log(
  works ? "PASS  the search works" : "FAIL  the search finds nothing at all",
);
console.log(
  found.length
    ? "FAIL  Dynamic Links in: " + found.join(", ")
    : "PASS  no Firebase Dynamic Links in the code",
);
process.exit(works && !found.length ? 0 : 1);
