/**
 * Store name + logo sync with the POS (StoreBrandSync.gs) on the REAL backend
 * sources against an in-memory spreadsheet and Drive: the signed-connection
 * proof, replay safety, "newest change wins" in both directions, logo checks,
 * the stamps written by the seller's own edits on mwakete.com, and seller isolation.
 */
const crypto = require("crypto");
const { makeBox, testPngBase64 } = require("./lib/gas-harness.js");
let pass = 0,
  fail = 0;
const ok = (n, c, e) => {
  if (c) {
    pass++;
    console.log("PASS  " + n);
  } else {
    fail++;
    console.log("FAIL  " + n + (e === undefined ? "" : "  [" + e + "]"));
  }
};

const box = makeBox({
  Owners: [
    [
      "OwnerId",
      "StoreSlug",
      "StoreName",
      "Status",
      "StoreType",
      "LogoUrl",
      "LogoFileId",
    ],
    ["own_a", "a", "Alpha Shop", "active", "", "", ""],
    ["own_b", "b", "Beta Shop", "active", "", "", ""],
    ["own_c", "c", "Gamma Shop", "active", "", "", ""],
    ["own_d", "d", "Delta Shop", "active", "", "", ""],
  ],
});
const A = { OwnerId: "own_a", StoreSlug: "a", StoreType: "" };
const B = { OwnerId: "own_b", StoreSlug: "b", StoreType: "" };
const rowOf = (id) =>
  box.__sheets.Owners.objects().find((r) => r.OwnerId === id);
const png = testPngBase64(40, 40);
const dataUrl = "data:image/png;base64," + png;

// --- off by default
const stubSend = () =>
  box.actionPosBrandSync({
    connectionId: "x",
    payload: "{}",
    signature: "a",
    timestamp: Date.now(),
  });
ok("refused while the hub is off", stubSend().code === "not_enabled");
box.__props.POS_HUB = "on";

const mk = (O) => {
  const c = box.actionCreatePosConnection(O, { name: "POS" });
  return { id: c.connectionId, secret: c.secret };
};
const ca = mk(A),
  cb = mk(B);

const send = (conn, payload, o) => {
  o = o || {};
  const text = typeof payload === "string" ? payload : JSON.stringify(payload);
  const ts = o.ts !== undefined ? o.ts : Date.now();
  const sig =
    o.sig ||
    crypto
      .createHmac("sha256", o.secret || conn.secret)
      .update(`${o.id || conn.id}.${ts}.${text}`)
      .digest("hex");
  return box.actionPosBrandSync({
    connectionId: o.id || conn.id,
    timestamp: ts,
    payload: text,
    signature: sig,
  });
};
const brand = (extra) => Object.assign({ type: "brand" }, extra);

// --- proof of who is calling
ok(
  "bad signature rejected",
  send(ca, brand({}), { sig: "f".repeat(64) }).code === "invalid_signature",
);
ok(
  "wrong secret rejected",
  send(ca, brand({}), { secret: "nope" }).code === "invalid_signature",
);
ok(
  "unknown connection looks the same",
  send(ca, brand({}), { id: "conn_nope" }).code === "invalid_signature",
);
ok(
  "stale timestamp rejected",
  send(ca, brand({}), { ts: Date.now() - 20 * 60000 }).code ===
    "stale_timestamp",
);
ok(
  "a signed request of another type is refused here",
  send(ca, { type: "sale", id: "S1", lines: [] }).code === "bad_payload",
);
ok("not JSON refused", send(ca, "not json").code === "bad_payload");
ok(
  "missing parts refused",
  box.actionPosBrandSync({ connectionId: ca.id }).code === "bad_request",
);
const big = send(ca, "x".repeat(310000));
ok("an oversize request is refused", big.code === "too_large");

// --- first link: no stamps anywhere, the store's own name stays and is handed back
let r = send(
  ca,
  brand({ name: "Teuea Local", nameAt: 0, logoAt: 0, hasLogo: false }),
);
ok("a signed request works", r.ok === true, JSON.stringify(r));
ok(
  "with no stamps the store keeps its own name",
  r.name === "Alpha Shop" && r.applied.name === false,
  JSON.stringify(r),
);
ok(
  "the connection shows as connected after a signed sync",
  /connected/i.test(
    box.actionPosHubStatus(A).connections.find((x) => x.connectionId === ca.id)
      .displayStatus,
  ),
);
ok(
  "the reply never contains the secret",
  JSON.stringify(r).indexOf(ca.secret) === -1,
);

// --- the POS changed the name later: it wins
const t1 = Date.now() - 2000;
r = send(
  ca,
  brand({ name: "Teuea Local", nameAt: t1, logoAt: 0, hasLogo: false }),
);
ok(
  "a newer POS name is applied",
  r.applied.name === true &&
    r.name === "Teuea Local" &&
    rowOf("own_a").StoreName === "Teuea Local",
  JSON.stringify(r),
);
ok(
  "the change is stamped on the store",
  Number(rowOf("own_a").NameUpdatedAt) > 0,
);
ok("other store untouched", rowOf("own_b").StoreName === "Beta Shop");

// --- replay of the same signed request is harmless
const raw = JSON.stringify(
  brand({
    name: "Replay Name",
    nameAt: Date.now() - 1000,
    logoAt: 0,
    hasLogo: false,
  }),
);
const ts0 = Date.now();
send(ca, raw, { ts: ts0 });
// the seller now edits the name on mwakete.com (the real action), which stamps it
const owners = () => box.__sheets.Owners.objects();
const cur = () => Object.assign({}, rowOf("own_a"));
const up = box.actionUpdateOwnerProfile(cur(), { storeName: "Web Name" });
ok("seller edit on mwakete.com works", up.ok === true, JSON.stringify(up));
const replay = send(ca, raw, { ts: ts0 });
ok(
  "replaying the older signed request does not undo the newer web edit",
  rowOf("own_a").StoreName === "Web Name" && replay.applied.name === false,
  rowOf("own_a").StoreName,
);
ok(
  "and the reply tells the POS the store name to adopt",
  replay.name === "Web Name" && replay.nameAt >= ts0,
);

// --- the store's stamp only moves when the name really changes
const stampBefore = Number(rowOf("own_a").NameUpdatedAt);
box.actionUpdateOwnerProfile(cur(), { storeName: "Web Name", phone: "12345" });
ok(
  "saving other fields with the same name does not re-stamp it",
  Number(rowOf("own_a").NameUpdatedAt) === stampBefore,
);

// --- too long a name for mwakete.com is reported, not applied
r = send(
  ca,
  brand({
    name: "N".repeat(40),
    nameAt: Date.now() + 1000,
    logoAt: 0,
    hasLogo: false,
  }),
);
ok(
  "a name over the marketplace limit is reported and not applied",
  /22 characters/.test(r.nameRejected || "") &&
    rowOf("own_a").StoreName === "Web Name",
  JSON.stringify(r),
);

// --- a far-future POS clock cannot lock the name against later edits
r = send(
  ca,
  brand({ name: "Future", nameAt: 9e15, logoAt: 0, hasLogo: false }),
);
ok(
  "a far-future stamp is accepted once but clamped to now",
  r.applied.name === true &&
    Number(rowOf("own_a").NameUpdatedAt) <= Date.now() + 1000,
  String(rowOf("own_a").NameUpdatedAt),
);

// --- control characters and blanks
const before = rowOf("own_a").StoreName;
r = send(
  ca,
  brand({ name: "   ", nameAt: Date.now() + 5000, logoAt: 0, hasLogo: false }),
);
ok(
  "a blank name is ignored",
  rowOf("own_a").StoreName === before && r.applied.name === false,
);

// --- logo from the POS
const L1 = Date.now() - 1000;
r = send(
  ca,
  brand({ name: before, nameAt: 0, logoAt: L1, hasLogo: true, logo: dataUrl }),
);
ok(
  "a newer POS logo is stored",
  r.applied.logo === true &&
    !!rowOf("own_a").LogoUrl &&
    !!rowOf("own_a").LogoFileId,
  JSON.stringify(r),
);
ok("the logo file is in Drive", !!box.__drive.files[rowOf("own_a").LogoFileId]);
ok("the logo stamp is set", Number(rowOf("own_a").LogoUpdatedAt) > 0);
const firstFile = rowOf("own_a").LogoFileId;
ok(
  "the reply does not send the logo back to the POS that just sent it",
  r.logo === undefined,
);

// replacing it removes the old file
r = send(
  ca,
  brand({
    name: before,
    nameAt: 0,
    logoAt: Date.now() + 10,
    hasLogo: true,
    logo: "data:image/png;base64," + testPngBase64(50, 50),
  }),
);
ok(
  "replacing the logo works and trashes the old file",
  r.applied.logo === true &&
    rowOf("own_a").LogoFileId !== firstFile &&
    box.__drive.files[firstFile].trashed === true,
);

// --- bad logos are refused and change nothing
const keep = rowOf("own_a").LogoFileId;
const bad = (logo) =>
  send(
    ca,
    brand({
      name: before,
      nameAt: 0,
      logoAt: Date.now() + 100000,
      hasLogo: true,
      logo,
    }),
  );
ok(
  "SVG refused",
  !!bad("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=").logoRejected,
);
ok(
  "a file that is not what it says is refused",
  !!bad(
    "data:image/png;base64," +
      Buffer.from("this is not a picture at all").toString("base64"),
  ).logoRejected,
);
ok("a non-data URL refused", !!bad("https://evil.example/x.png").logoRejected);
ok(
  "an oversize logo refused",
  !!bad("data:image/png;base64," + "A".repeat(250000)).logoRejected,
);
ok("refused logos change nothing", rowOf("own_a").LogoFileId === keep);

// --- the seller uploads a newer logo on mwakete.com: the POS is handed it
const webPng = testPngBase64(64, 64);
const upl = box.actionUploadStoreLogo(cur(), {
  mimeType: "image/png",
  imageBase64: webPng,
});
ok(
  "seller logo upload on mwakete.com works and is stamped",
  upl.ok === true && Number(rowOf("own_a").LogoUpdatedAt) > 0,
  JSON.stringify(upl),
);
r = send(ca, brand({ name: before, nameAt: 0, logoAt: L1, hasLogo: true }));
ok(
  "the POS is handed the newer store logo",
  r.logo === "data:image/png;base64," + webPng,
  String(r.logo).slice(0, 40),
);
ok(
  "and the POS is not sent it when it asks not to",
  send(
    ca,
    brand({
      name: before,
      nameAt: 0,
      logoAt: L1,
      hasLogo: true,
      wantLogo: false,
    }),
  ).logo === undefined,
);
ok(
  "nor when it is already up to date",
  send(
    ca,
    brand({
      name: before,
      nameAt: 0,
      logoAt: Number(rowOf("own_a").LogoUpdatedAt),
      hasLogo: true,
    }),
  ).logo === undefined,
);

// --- first link: the store has a logo and the POS has none, no stamps
const rowA = rowOf("own_a");
box.__sheets.Owners.objects();
r = send(
  ca,
  brand({
    name: before,
    nameAt: 0,
    logoAt: Number(rowA.LogoUpdatedAt),
    hasLogo: false,
  }),
);
ok(
  "a POS with no logo is given the store logo even when the stamps are equal",
  typeof r.logo === "string" && r.logo.indexOf("data:image/png;base64,") === 0,
);

// --- a stored logo that is too large to hand over is explained
const fid = rowOf("own_a").LogoFileId;
const realGet = box.__drive.files[fid].getBlob;
box.__drive.files[fid].getBlob = () => ({
  getBytes: () => new Array(1700 * 1024).fill(1),
  getContentType: () => "image/png",
});
r = send(ca, brand({ name: before, nameAt: 0, logoAt: 1, hasLogo: true }));
ok(
  "an oversize store logo is explained, not sent",
  r.logo === undefined && /too large/.test(r.logoNote || ""),
  JSON.stringify(r).slice(0, 120),
);
box.__drive.files[fid].getBlob = realGet;

// --- removal from the POS
r = send(
  ca,
  brand({
    name: before,
    nameAt: 0,
    logoAt: Date.now() + 20,
    hasLogo: false,
    logo: "",
  }),
);
ok(
  "a newer removal clears the store logo and trashes the file",
  r.applied.logo === true &&
    rowOf("own_a").LogoUrl === "" &&
    box.__drive.files[fid].trashed === true,
  JSON.stringify(r),
);
r = send(ca, brand({ name: before, nameAt: 0, logoAt: 5, hasLogo: true }));
ok(
  "a POS still holding an older logo is told the store has none now",
  r.logo === "",
  JSON.stringify(r),
);

// --- isolation: B's connection only ever touches B
r = send(
  cb,
  brand({
    name: "Beta Two",
    nameAt: Date.now() - 100,
    logoAt: Date.now() - 100,
    hasLogo: true,
    logo: dataUrl,
  }),
);
ok(
  "B's connection changes B",
  rowOf("own_b").StoreName === "Beta Two" && !!rowOf("own_b").LogoUrl,
);
ok(
  "and leaves A alone",
  rowOf("own_a").StoreName === before && rowOf("own_a").LogoUrl === "",
);
ok(
  "A's secret does not work on B's connection id",
  send(ca, brand({}), { id: cb.id }).code === "invalid_signature",
);

// --- paused or disconnected connections are refused
box.actionSetPosConnectionState(A, { connectionId: ca.id, state: "pause" });
ok("a paused connection is refused", send(ca, brand({})).code === "paused");
box.actionSetPosConnectionState(A, {
  connectionId: ca.id,
  state: "disconnect",
});
ok(
  "a disconnected connection looks like a bad signature",
  send(ca, brand({})).code === "invalid_signature",
);

// --- first link: an EMPTY store is filled in by the POS's logo; a store that already has one wins a tie
const C = { OwnerId: "own_c", StoreSlug: "c", StoreType: "" };
const D = { OwnerId: "own_d", StoreSlug: "d", StoreType: "" };
const cc = mk(C), cd = mk(D);
r = send(cc, brand({ name: "Gamma Shop", nameAt: 0, logoAt: 0, hasLogo: false, logo: dataUrl }));
ok("first link: the POS logo fills in a store that has none", r.applied.logo === true && !!rowOf("own_c").LogoUrl, JSON.stringify(r));
const gammaFile = rowOf("own_c").LogoFileId;
r = send(cc, brand({ name: "Gamma Shop", nameAt: 0, logoAt: 0, hasLogo: false, logo: "data:image/png;base64," + testPngBase64(50, 50) }));
ok("...but only while it is empty: a second offer does not replace it", r.applied.logo === false && rowOf("own_c").LogoFileId === gammaFile, JSON.stringify(r));

// a store with a logo that has no stamp yet (it predates this feature), and a POS that says "treat me as empty"
const old = box.uploadImage(Buffer.from(png, "base64"), "image/png", "old_logo", box.getImageFolder);
const ownersSheet = box.getSheet("Owners");
box.updateRowFromObject(ownersSheet, box.findRowById(ownersSheet, "OwnerId", "own_d").__row, { LogoUrl: old.imageUrl, LogoFileId: old.imageFileId });
ok("(setup) the store's own logo has no stamp", !rowOf("own_d").LogoUpdatedAt);
r = send(cd, brand({ name: "Delta Shop", nameAt: 0, logoAt: 0, hasLogo: false, logo: dataUrl }));
ok("first link: the store's own logo wins and is handed over", r.applied.logo === false && r.logo === "data:image/png;base64," + png, JSON.stringify(r).slice(0, 160));
ok("and the store's logo is untouched", rowOf("own_d").LogoFileId === old.imageFileId);

// a removal on record is not undone by an older offer (replay safety)
r = send(cc, brand({ name: "Gamma Shop", nameAt: 0, logoAt: Date.now() + 5, hasLogo: false, logo: "" }));
ok("(setup) removal applied", r.applied.logo === true && rowOf("own_c").LogoUrl === "");
r = send(cc, brand({ name: "Gamma Shop", nameAt: 0, logoAt: 1, hasLogo: false, logo: dataUrl }));
ok("an older offer does not undo a newer removal", r.applied.logo === false && rowOf("own_c").LogoUrl === "", JSON.stringify(r));

// --- wiring
const fs = require("fs"),
  path = require("path");
const code = fs.readFileSync(
  path.join(__dirname, "../apps-script/Code.gs"),
  "utf8",
);
ok(
  "posBrandSync is a routed action",
  /case 'posBrandSync': return jsonOut\(actionPosBrandSync\(body\)\)/.test(
    code,
  ),
);
ok(
  "posBrandSync is in the public list (it proves itself, no seller session)",
  /'posPush',\s*\n[^\n]*\n\s*'posBrandSync',/.test(code),
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
