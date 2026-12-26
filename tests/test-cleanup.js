/**
 * CleanUp.gs (owner request, 26 Dec 2026): erases every store and record after
 * a preview, a typed confirmation and a checked backup. Real backend sources
 * (gas-harness).
 */
const fs = require("fs");
const path = require("path");
const { makeBox, FakeSheet } = require("./lib/gas-harness.js");
const DIR = path.resolve(__dirname, "../apps-script");
const R = [];
const ok = (n, c, e) =>
  R.push([
    c ? "PASS" : "FAIL",
    n,
    e === undefined ? "" : String(e).slice(0, 500),
  ]);
const fails = (fn) => {
  try {
    fn();
    return "";
  } catch (e) {
    return e.message;
  }
};
const long = (s) => s.padEnd(24, "x");

function shop(over) {
  const box = makeBox(
    Object.assign(
      {
        Owners: [
          [
            "OwnerId",
            "StoreName",
            "StoreSlug",
            "Email",
            "Phone",
            "Status",
            "CreatedAt",
            "LogoFileId",
          ],
          [
            "o1",
            "Tia Store",
            "tia",
            "tia@x.com",
            "07300001",
            "active",
            "2026-10-01",
            long("logo1"),
          ],
          [
            "adm",
            "Admin",
            "admin",
            "boss@mwakete.com",
            "07300002",
            "active",
            "2026-01-01",
            long("admlogo"),
          ],
          ["o2", '=HYPERLINK("x")', "moa", "moa@x.com", "", "closed", "", ""],
        ],
        Sessions: [
          ["Token", "OwnerId", "ExpiresAt"],
          ["t1", "o1", ""],
          ["t2", "adm", ""],
        ],
        Products: [
          [
            "ProductId",
            "OwnerId",
            "StoreSlug",
            "Name",
            "ImageFileId",
            "ImageFileId2",
            "ImagesJson",
          ],
          [
            "p1",
            "o1",
            "tia",
            "Rice",
            "cld:rice",
            "",
            JSON.stringify([
              { id: "a", url: "u", fileId: "cld:rice" },
              { id: "b", url: "u", fileId: long("photo2") },
            ]),
          ],
          ["p2", "o1", "tia", "Fan", long("strange"), "", ""],
        ],
        Variants: [
          ["VariantId", "ProductId", "Price"],
          ["v1", "p1", 5],
        ],
        Orders: [
          ["OrderId", "OwnerId", "StoreSlug", "Status"],
          ["r1", "o1", "tia", "Paid"],
          ["r2", "o1", "tia", "Cancelled"],
        ],
        FeaturePurchases: [
          ["PurchaseId", "ScreenshotUrl"],
          ["f1", "https://drive.google.com/file/d/" + long("shot1") + "/view"],
        ],
        Drivers: [
          ["DriverId", "IdFileId", "ContractFileIds"],
          ["d1", long("id1"), long("c1") + "," + long("c2")],
        ],
        InventoryConnections: [
          ["ConnectionId", "OwnerId"],
          ["con1", "o1"],
        ],
        Categories: [
          ["CategoryId", "CategoryName"],
          ["food", "Food"],
        ],
        TxConfig: [
          ["Key", "Value"],
          ["k", "v"],
        ],
        "My notes": [["Note"], ["keep me"]],
      },
      over || {},
    ),
  );
  box.Logger = { log() {} };
  box.__props.ADMIN_EMAILS = "boss@mwakete.com";
  box.__props.POSSECRET_con1 = "x";
  box.__props.PEPPER = "pep";
  box.__props.IMAGE_FOLDER_ID = "folder_img";
  // Drive: the spreadsheet can be copied; files know the folder they are in.
  const files = {};
  ["logo1", "admlogo", "photo2", "shot1", "id1", "c1", "c2"].forEach((n) => {
    files[long(n)] = { folder: "folder_img" };
  });
  files[long("strange")] = { folder: "folder_someone_else" };
  const copies = {};
  const ss = box.SpreadsheetApp.getActive();
  box.DriveApp.getFileById = (id) => {
    if (id === box.__masterId)
      return {
        makeCopy: (name) => {
          const tabs = {};
          ss.getSheets().forEach((s) => {
            tabs[s.name] = new FakeSheet(s.name, s.grid);
          });
          if (box.__badCopy)
            tabs.Orders = new FakeSheet("Orders", [["OrderId"]]);
          copies["copy" + (Object.keys(copies).length + 1)] = { name, tabs };
          return { getId: () => "copy" + Object.keys(copies).length };
        },
      };
    const f = files[id];
    if (!f || f.trashed) throw new Error("No item");
    return {
      getParents: () => {
        let n = 0;
        return {
          hasNext: () => n < 1,
          next: () => {
            n++;
            return { getId: () => f.folder };
          },
        };
      },
      setTrashed: () => {
        f.trashed = true;
      },
    };
  };
  const open = box.SpreadsheetApp.openById;
  box.SpreadsheetApp.openById = (id) =>
    copies[id]
      ? { getSheetByName: (n) => copies[id].tabs[n] || null }
      : open(id);
  const cloud = [];
  box.deleteCloudinaryImage = (id) => cloud.push(id);
  const rows = (n) =>
    box.__sheets[n]
      ? box.__sheets[n].grid
          .slice(1)
          .filter((r) => r.some((v) => v !== "" && v !== undefined))
      : [];
  const type = (t) => {
    box.__sheets.CleanUp.grid[3][1] = t;
  };
  const all = () =>
    JSON.stringify(
      Object.keys(box.__sheets)
        .filter((n) => n !== "CleanUp")
        .map((n) => [n, rows(n)]),
    );
  return { box, files, copies, cloud, rows, type, all };
}

/* ---- every tab the backend uses is on one of the two lists ---- */
{
  const { box } = shop();
  const src = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".gs") && f !== "CleanUp.gs")
    .map((f) => fs.readFileSync(path.join(DIR, f), "utf8"))
    .join("\n");
  const used = new Set(
    Object.keys(box.REQUIRED_TABS).concat(
      box.CRITICAL_TABS,
      box.ORDERS_ARCHIVE_TAB_NAME,
    ),
  );
  for (const m of src.matchAll(
    /(?:getSheet|getSheetByName|getSheetCreating|insertSheet|hubSheet|txSheet|txRows|deliveryRows)\(\s*'([A-Za-z_]+)'/g,
  ))
    used.add(m[1]);
  const lists = [...box.CLEANUP_ERASE_TABS, ...box.CLEANUP_KEEP_TABS];
  const missing = [...used].filter((n) => !lists.includes(n));
  ok(
    "every tab the backend uses is either erased or kept on purpose",
    missing.length === 0 && used.size > 60,
    missing.join(", "),
  );
  ok("no tab is on both lists or twice", new Set(lists).size === lists.length);
  ok(
    "no list names a tab the backend does not have",
    lists.every((n) => src.includes("'" + n + "'") || used.has(n)),
    lists
      .filter((n) => !src.includes("'" + n + "'") && !used.has(n))
      .join(", "),
  );
  ok("nothing in doGet/doPost can reach it", !/cleanUp(Step|_)/.test(src));
}

/* ---- step 1 ---- */
{
  const s = shop();
  const before = s.all();
  const msg = s.box.cleanUpStep1_Preview();
  ok("the preview erases nothing", s.all() === before);
  ok(
    "it lists each store with its products and paid orders",
    /Tia Store {2}\| {2}tia {2}\| {2}active {2}\| {2}2026-10-01 {2}\| {2}2 {2}\| {2}2 \(1\)/.test(
      msg,
    ),
    msg,
  );
  ok(
    "it names the kept admin and the tab it does not know",
    /KEPT: ADMIN ACCOUNT\nAdmin/.test(msg) &&
      /DOES NOT KNOW {2}\| {2}My notes/.test(msg),
    msg,
  );
  ok(
    "a store name cannot run as a formula in the tab",
    s.box.__sheets.CleanUp.grid.some((r) => r[0] === '\'=HYPERLINK("x")'),
  );
  ok(
    "the words to type are shown",
    /type {2}ERASE 2 STORES {2}in/.test(msg),
    msg,
  );
  s.type("ERASE 2 STORES");
  s.box.cleanUpStep1_Preview();
  ok(
    "a new preview empties the yellow cell again",
    s.box.__sheets.CleanUp.grid[3][1] === "",
  );
}

/* ---- step 2 refuses ---- */
{
  const s = shop();
  const before = s.all();
  ok(
    "no preview: refuses",
    /cleanUpStep1_Preview first/.test(fails(() => s.box.cleanUpStep2_Erase())),
  );
  s.box.cleanUpStep1_Preview();
  ok(
    "nothing typed: refuses",
    /yellow cell/.test(fails(() => s.box.cleanUpStep2_Erase())),
  );
  s.type("yes");
  ok(
    "other words: refuses",
    /yellow cell/.test(fails(() => s.box.cleanUpStep2_Erase())),
  );
  s.type("ERASE 2 STORES");
  s.box.__sheets.Orders.grid.push(["r9", "o1", "tia", "Paid"]);
  ok(
    "an order came in since the preview: refuses",
    /since the preview/.test(fails(() => s.box.cleanUpStep2_Erase())),
  );
  s.box.__sheets.Orders.grid.pop();
  s.box.__badCopy = true;
  ok(
    "an incomplete backup: refuses",
    /backup copy is not complete \(tab Orders\)/.test(
      fails(() => s.box.cleanUpStep2_Erase()),
    ),
  );
  s.box.__badCopy = false;
  const st = JSON.parse(s.box.__props.CLEANUP_STATE);
  st.at -= 25 * 3600000;
  s.box.__props.CLEANUP_STATE = JSON.stringify(st);
  ok(
    "a preview from yesterday: refuses",
    /too old/.test(fails(() => s.box.cleanUpStep2_Erase())),
  );
  ok(
    "step 3 before step 2: refuses",
    /steps 1 and 2 first/.test(fails(() => s.box.cleanUpStep3_DeletePhotos())),
  );
  ok(
    "and none of these erased anything",
    s.all() === before && s.box.__props.POSSECRET_con1 === "x",
  );
  s.box.__props.ADMIN_EMAILS = "";
  ok(
    "no admin account set: refuses, or you would be locked out",
    /lock you out/.test(fails(() => s.box.cleanUpStep1_Preview())),
  );
}

/* ---- step 2 ---- */
{
  const s = shop();
  const admin = JSON.stringify(s.box.__sheets.Owners.grid[2]);
  const heads = JSON.stringify(
    Object.values(s.box.__sheets).map((x) => x.grid[0]),
  );
  s.box.cleanUpStep1_Preview();
  s.type("ERASE 2 STORES");
  const msg = s.box.cleanUpStep2_Erase();
  const left = s.box.CLEANUP_ERASE_TABS.filter(
    (n) => n !== "Owners" && s.rows(n).length,
  );
  ok("every erased tab is empty", left.length === 0, left.join(", "));
  ok(
    "only the admin account is left, cell for cell",
    s.rows("Owners").length === 1 &&
      JSON.stringify(s.rows("Owners")[0]) === admin,
    JSON.stringify(s.rows("Owners")),
  );
  ok(
    "the headings are untouched",
    JSON.stringify(
      Object.values(s.box.__sheets)
        .filter((x) => x.name !== "CleanUp")
        .map((x) => x.grid[0]),
    ) === heads,
  );
  ok(
    "settings and unknown tabs are untouched",
    s.rows("Categories").length === 1 &&
      s.rows("TxConfig").length === 1 &&
      s.rows("My notes").length === 1,
  );
  ok(
    "the till keys are gone, other secrets stay",
    !("POSSECRET_con1" in s.box.__props) && s.box.__props.PEPPER === "pep",
  );
  const copy = s.copies.copy1;
  ok(
    "the backup holds everything",
    copy.tabs.Orders.grid.length === 3 &&
      copy.tabs.Owners.grid.length === 4 &&
      msg.includes(copy.name),
    msg,
  );
  ok("no email went out", s.box.__mail.length === 0);
  ok(
    "no photo is touched yet",
    s.cloud.length === 0 && !Object.values(s.files).some((f) => f.trashed),
  );
  ok(
    "shoppers see an empty shop at once",
    s.box.actionListStores({}).stores.length === 0,
    JSON.stringify(s.box.actionListStores({})),
  );

  /* ---- step 3 ---- */
  s.box.cleanUpStep3_DeletePhotos();
  ok(
    "photos and documents of the erased records are deleted, each once",
    JSON.stringify(s.cloud) === '["rice"]' &&
      ["logo1", "photo2", "shot1", "id1", "c1", "c2"].every(
        (n) => s.files[long(n)].trashed,
      ),
    JSON.stringify([s.cloud, s.files]),
  );
  ok("the admin's picture stays", !s.files[long("admlogo")].trashed);
  ok(
    "a file outside Mwakete's folders is never touched",
    !s.files[long("strange")].trashed,
  );
  ok(
    "a second erase needs a new preview",
    /Preview first/.test(fails(() => s.box.cleanUpStep2_Erase())),
  );
}

/* ---- the admin can get in afterwards ---- */
{
  const s = shop({
    Owners: [['OwnerId', 'StoreName', 'StoreSlug', 'Email', 'Phone', 'Status', 'CustomerId', 'ApprovalStatus'],
      ['adm', 'Admin', 'admin', 'boss@mwakete.com', '07300002', 'active', 'cust_old', 'approved'],
      ['o1', 'Tia Store', 'tia', 'tia@x.com', '', 'active', 'cust_tia', 'approved']],
    Customers: [['CustomerId', 'Name', 'Email', 'Phone', 'EmailVerified', 'CreatedAt', 'UpdatedAt', 'PasswordHash'],
      ['cust_old', 'Boss', 'boss@mwakete.com', '', 'true', '', '', '']],
    CustomerSessions: [['Token', 'CustomerId', 'CreatedAt', 'ExpiresAt']],
    CustomerCodes: [['Token', 'Email', 'Code', 'Purpose', 'Name', 'Phone', 'CreatedAt', 'ExpiresAt', 'Attempts']],
    TwoFACodes: [['Token', 'OwnerId', 'Code', 'Purpose', 'CreatedAt', 'ExpiresAt', 'Attempts']]
  });
  Object.assign(s.box.__props, { PASSWORD_ITERATIONS: '1000' });
  s.box.cleanUpStep1_Preview();
  s.type('ERASE 1 STORE');
  s.box.cleanUpStep2_Erase();
  // Google counts only rows that hold something; the harness keeps blank ones.
  Object.values(s.box.__sheets).forEach((x) => { x.grid = x.grid.filter((r, i) => i === 0 || r.some((v) => v !== '')); });
  ok('the admin row keeps everything but the link to the erased account', JSON.stringify(s.rows('Owners')) === JSON.stringify([['adm', 'Admin', 'admin', 'boss@mwakete.com', '07300002', 'active', '', 'approved']]), JSON.stringify(s.rows('Owners')));
  const reg = s.box.actionRegisterCustomer({ name: 'Boss', email: 'boss@mwakete.com', password: 'correct horse 9 battery' });
  const code = s.box.__sheets.CustomerCodes.objects().pop();
  const acc = s.box.actionVerifyCustomerEmail({ token: reg.pendingToken, code: code.Code });
  const back = s.box.actionOwnerFromCustomer({ customerToken: acc.token });
  ok('a new account with the admin email opens the admin store (with its emailed code)', back.ok && back.twoFactorRequired === true, JSON.stringify(back));
}

/* ---- stopped half-way ---- */
{
  const s = shop();
  s.box.cleanUpStep1_Preview();
  s.type("ERASE 2 STORES");
  const real = s.box.__sheets.Orders.getRange;
  s.box.__sheets.Orders.getRange = function (r, c, n, m) {
    if (r === 2 && s.rows("Products").length === 0)
      throw new Error("Google stopped");
    return real.call(this, r, c, n, m);
  };
  ok(
    "(stopped in the middle)",
    /Google stopped/.test(fails(() => s.box.cleanUpStep2_Erase())) &&
      s.rows("Orders").length === 2,
  );
  s.box.__sheets.Orders.getRange = real;
  ok(
    "a preview is refused until it is finished",
    /not finished/.test(fails(() => s.box.cleanUpStep1_Preview())),
  );
  s.box.cleanUpStep2_Erase();
  ok(
    "running step 2 again finishes the job with the first backup",
    s.rows("Orders").length === 0 &&
      s.rows("Owners").length === 1 &&
      Object.keys(s.copies).length === 1,
  );
}

let f = 0;
console.log("\n--- clean-up (CleanUp.gs) ---");
for (const [s, n, e] of R) {
  if (s === "FAIL") f++;
  console.log(`${s}  ${n}${e && s === "FAIL" ? "  [" + e + "]" : ""}`);
}
console.log(`\n${R.length - f}/${R.length} passed`);
process.exit(f ? 1 : 0);
