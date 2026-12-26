/**
 * The check before a backend deploy (tools/compare-appscript.sh), on folders
 * laid out as clasp downloads them: scripts as .js, where the repo has .gs.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
let pass = 0,
  fail = 0;
const ok = (n, c, e) => {
  if (c) pass++;
  else fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") + n + (c || e === undefined ? "" : "\n" + e),
  );
};

function compare(live, repo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "compare-"));
  for (const [name, files] of [
    ["live", live],
    ["repo", repo],
  ]) {
    fs.mkdirSync(path.join(dir, name));
    Object.entries(files).forEach(([f, text]) =>
      fs.writeFileSync(path.join(dir, name, f), text),
    );
  }
  const r = spawnSync(
    "bash",
    [
      path.join(ROOT, "tools/compare-appscript.sh"),
      path.join(dir, "live"),
      path.join(dir, "repo"),
    ],
    { encoding: "utf8" },
  );
  fs.rmSync(dir, { recursive: true, force: true });
  const part = (from, to) =>
    (r.stdout.split(from)[1] || "")
      .split(to)[0]
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => /\.(gs|json|html)$/.test(s))
      .join();
  return {
    code: r.status,
    out: r.stdout + r.stderr,
    deletes: part("DELETE these):", "Only in the repo"),
    adds: part("ADD these):", "Changed"),
    changes: part("REPLACE these):", "::error"),
  };
}

const REPO = { "Code.gs": "a\n", "Db.gs": "b\n", "appsscript.json": "{}\n" };
let r = compare(
  {
    "Code.js": "a\n",
    "Db.js": "b\n",
    "appsscript.json": "{}\n",
    ".clasp.json": "{}",
  },
  REPO,
);
ok(
  "the same project: nothing to delete, add or change",
  r.code === 0 && !r.deletes && !r.adds && !r.changes,
  r.out,
);

r = compare(
  { "Code.js": "a\n", "Db.js": "old\n", "appsscript.json": "{}\n" },
  { ...REPO, "New.gs": "n\n" },
);
ok(
  "lists only the new file and the changed one",
  r.code === 0 && r.adds === "New.gs" && r.changes === "Db.gs" && !r.deletes,
  r.out,
);

r = compare(
  {
    "Code.js": "a\n",
    "Db.js": "b\n",
    "HandMade.js": "x\n",
    "appsscript.json": "{}\n",
  },
  REPO,
);
ok(
  "a script that exists only in the live project stops the deploy",
  r.code === 1 && r.deletes === "HandMade.gs",
  r.out,
);
r = compare(
  {
    "Code.js": "a\n",
    "Db.js": "b\n",
    "Page.html": "<p>\n",
    "appsscript.json": "{}\n",
  },
  REPO,
);
ok(
  "...and so does an html file",
  r.code === 1 && r.deletes === "Page.html",
  r.out,
);

r = compare({ "appsscript.json": "{}\n" }, REPO);
ok(
  'an empty download stops it, and is not read as "everything is new"',
  r.code === 1 && /cannot be compared/.test(r.out),
  r.out,
);
r = compare(
  { "Code.js": "a\r\n", "Db.js": "b", "appsscript.json": "{}" },
  REPO,
);
ok("line endings are not a change", r.code === 0 && !r.changes, r.out);
r = compare(
  { "Code.gs": "a\n", "Db.gs": "x\n", "appsscript.json": "{}\n" },
  REPO,
);
ok(
  "works if clasp ever keeps the .gs name",
  r.code === 0 && r.changes === "Db.gs",
  r.out,
);

const wf = fs.readFileSync(
  path.join(ROOT, ".github/workflows/deploy-appscript.yml"),
  "utf8",
);
ok(
  "the workflow runs this check before it publishes",
  wf.indexOf("bash tools/compare-appscript.sh /tmp/live apps-script") > 0 &&
    wf.indexOf("tools/compare-appscript.sh") <
      wf.indexOf("@google/clasp@2 push"),
);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
