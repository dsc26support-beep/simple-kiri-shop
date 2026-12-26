# handoff: pos-hub-firebase-phase-a
project: mwakete-marketplace
type: code (+ apps-script backend, Firebase POS)
generated: 2026-12-26 00:08
goal: Mwakete marketplace (mwakete.com — static GitHub Pages + Google Apps Script
+ Google Sheet) and POS (mwakete-pos.web.app — Firebase PWA). This session: POS↔
marketplace Integration Hub push (provisioning + UI toggle + docs) and drafting
the Firebase migration's first slice (vendor onboarding, free tier).

## next-steps  <!-- resume here -->
1. PR #264 (simple-kiri-shop, draft) — Firebase Phase A plan doc. Owner to merge,
   AND answer its 3 open questions (below) before any Phase A build.
2. HUB PUSH Steps 3-4 (owner-side, deferred): reminder trig_018kChvPxdjp8CNdEWyhke6F
   fires 2027-02-25 09:00 Pacific/Tarawa. Step3 = tick POS Settings toggle "Send
   in-store sales to my Mwakete online store" per device (or console
   POSDB.put("settings",{key:"mwaketeHubPush",value:true})); Step4 = test sale →
   mwakete.com/owner/integrations.html shows Connected + stock drop.
3. FIREBASE MIGRATION Week 1 "the seam": reminder trig_01TiiZumSCSBh4ZiHaidpWac
   fires 2027-01-23 09:00 Pacific/Tarawa.
4. (Optional) "Install Android app" button in POS index.html.

## state
- done: Hub push CODE live both sides (marketplace IntegrationHub.gs+posPush in
  deployed ver nodiag1-2026-12-16; mwakete-pos #20 signer / #21 frontend push /
  #22 doc, all merged, main 120005d after #23).
- done: POS Settings TOGGLE for mwaketeHubPush — mwakete-pos#23 MERGED +
  Firebase-deployed (live). 444 POS tests pass.
- done: Hub provisioning Steps 1-2 owner-reported done (POS_HUB=on + connection;
  POS backend Script Props MWAKETE_URL/CONN_ID/SECRET).
- done: docs — connect guide (#263, docs/pos-connect-guide.md) + shareable page
  claude.ai/artifact/PwA3wnH8Cf1QExDsf6Qbv2; Firebase Phase A plan (#264 draft).
- done earlier: chat chips #262; dead-page loader fixes #256/#257/#259/#260/#261;
  Android APK; clasp rotation; system-map #253/#255; migration roadmap #254.
- wip: #264 awaiting owner merge + answers.

## changes (this session, all on branch claude/kiribati-shoppers-landing-bpvk5q)
- A docs/pos-connect-guide.md — store-owner connect guide (#263, merged)
- A docs/firebase-phase-a-onboarding.md — Phase A plan (#264, draft)
- (mwakete-pos) M index.html, js/app.js, service-worker.js v43→v44,
  tests/mwakete-push.frontend.test.js — the toggle (#23, merged)

## decisions  <!-- carried forward + new -->
- Vendor onboarding target = AUTO-CREATE each vendor's data under Mwakete's own
  account, CENTRAL ownership (owner's explicit choice this session). The clean
  form of that = Firebase multi-tenant, NOT per-vendor Sheets or per-vendor Apps
  Script. Do it as ONE shared backend, each vendor = a document.
- Phase A on FREE Spark plan: Firestore + Security Rules + client transactions
  for onboarding & stock; NO Cloud Functions, NO billing card. Blaze (Functions,
  marketplace forwarding, bulk import) deferred to Phase B. Cost now = $0.
- Hub push: server-side signed in POS Apps Script backend; secret only in Script
  Props, never browser/Git/chat; off by default; matches items by SKU/barcode/
  variant, never name; cash=paid, card/mobile=recorded.
- Migration defaults (roadmap #254): strangler-fig behind the backend seam;
  per-store flag; customers first; stay on GitHub Pages; $0 auto-approved, ASK
  before any paid.

## verified
- works: 444/444 POS unit tests (incl. new toggle wiring test); #23 Firebase
  "Deploy POS" Actions run = success; #262/#263 CI green.
- unverified: hub push end-to-end (needs owner Steps 3-4; sandbox cannot reach
  script.google.com or mwakete-pos.web.app).

## gotchas
- *** mwakete-pos LOCAL CLONE: git fetch serves a STALE cached origin/main (was
  stuck at #18). gh api shows TRUE main. To branch off real main: gh api
  repos/.../commits/main for sha → git fetch origin <sha> → branch off FETCH_HEAD.
  simple-kiri-shop fetches fine. ***
- POS/GCP owned by admin@mwakete.com (NOT the dsc26 gmail). Cost: ALWAYS ask.
- script.google.com + mwakete-pos.web.app NOT reachable from sandbox → Apps
  Script/dashboard/POS steps are owner-side; verify Firebase deploys via Actions.
- NEVER handle the hub Secret (dashboard-generated, shown once, owner-entered).
- gh api REST only (no GraphQL/porcelain). PR body: -F body=@file. ready/merge:
  POST .../pulls/N/ccr/ready_for_review then PUT .../merge squash + full sha.
  "Cannot force-push to this branch" remote line is benign (push still lands).
- simple-kiri-shop squash-merge → after merge reset --hard origin/main +
  force-with-lease. mwakete-pos: fresh claude/<topic>-<ts> branch.
- JS/CSS auto-formatter reformats on Edit/Write → patch repo JS/CSS via /tmp
  python script run through Bash. Bash hook: ≤10 seps, ≤500 chars, no inline
  multi-stmt python. .handoff/LIVE.md kept by Stop hook (commit only that file).
- Owner prefers short (10-100 word) chat answers.

## git
- branch: claude/kiribati-shoppers-landing-bpvk5q
- uncommitted: clean (this handoff file pending commit)
- recent: bebfe0c Phase A plan; 205b549 connect guide (#263); 862fb3b chat chips (#262)

## open-questions  <!-- #264 needs these before Phase A build -->
- Vendor identity: email sign-in, or invite codes the owner issues?
- Keep marketplace hub push on Apps Script during Phase A (recommended, free), or
  move it too (Phase B, needs Blaze)?
- Pilot vendor: owner's own shop first, or a friendly vendor?
- Merge #264 now? Do hub Steps 3-4 at Feb reminder or sooner? Start migration at
  Jan reminder or sooner?
