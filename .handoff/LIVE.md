# LIVE handoff (telegraphic)
updated: 2026-12-25 (POS toggle merged+deployed; connect-guide doc merged; hub Steps 3-4 deferred ~2 months)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Sheet) + POS (mwakete-pos.web.app,
Firebase). Recent: switch ON the POS->marketplace Integration Hub push + give
owners/vendors a UI toggle and a user guide for it.

## next-steps
1. HUB PUSH Steps 3-4 DEFERRED by owner ~2 months -> reminder
   trig_018kChvPxdjp8CNdEWyhke6F fires 2027-02-25 09:00 Pacific/Tarawa into THIS
   session. Step1 (POS_HUB=on + "Mwakete POS" connection) & Step2 (POS backend
   Script Props MWAKETE_URL/CONN_ID/SECRET) owner-reported DONE. Remaining:
   Step3 tick POS Settings toggle "Send in-store sales to my Mwakete online store"
   (per-device) OR console POSDB.put("settings",{key:"mwaketeHubPush",value:true});
   Step4 test sale -> mwakete.com/owner/integrations.html flips Connected + stock
   drop (matches by SKU/barcode/variant, never name). Sandbox CANNOT verify.
2. FIREBASE MIGRATION Week 1 "the seam": reminder trig_01TiiZumSCSBh4ZiHaidpWac
   fires 2027-01-23 09:00 Pacific/Tarawa.
3. (Optional) "Install Android app" button in POS index.html.

## state (DONE + merged)
- POS TOGGLE mwakete-pos#23 MERGED + Firebase-deployed (live on mwakete-pos.web.app):
  Settings checkbox reads/writes mwaketeHubPush; no console needed. 444 POS tests.
- CONNECT GUIDE: shareable page claude.ai/artifact/PwA3wnH8Cf1QExDsf6Qbv2 (private
  to owner; share via page Share menu) + repo docs/pos-connect-guide.md MERGED
  (simple-kiri-shop#263, main 205b549). Store-owner 4-step walkthrough.
- CHAT CHIPS #262 MERGED; dead-page fixes #256/#257/#259/#260/#261 MERGED.
- ANDROID APK live; CLASP rotation done (getVersion nodiag1-2026-12-16).
- HUB CODE both sides merged & live: marketplace IntegrationHub.gs+posPush (in
  nodiag1, since #227); mwakete-pos #20 signer/#21 frontend/#22 doc (main 37de108).

## decisions (why)
- Vendors connect the SAME way, each with their OWN POS + OWN Google backend/Sheet;
  Mwakete does NOT auto-create/populate a vendor's Sheet. Hub syncs only once they
  set that up themselves. POS_HUB=on is platform-admin (per-store enable).
- Toggle: label.check in settingsForm, boolean in settings store, SW cache
  v43->v44. No push behaviour change (off unless setting true + Google backend).
- Secret stays in POS backend only; never browser/Git/chat.
- No cost (Apps Script+Sheets) -> no approval gate.

## gotchas
- *** mwakete-pos LOCAL CLONE origin/main CACHED STALE (stuck old ref). git fetch
  returns stale; gh api shows TRUE main. To branch off real main: gh api
  .../commits/main for sha, then git fetch origin <sha>, branch off FETCH_HEAD.
  simple-kiri-shop origin/main fetches fine. ***
- POS/GCP owned by admin@mwakete.com (NOT gmail). script.google.com +
  mwakete-pos.web.app NOT reachable from sandbox -> provisioning owner-side only;
  POS Firebase deploy verified via Actions run, not curl.
- NEVER handle the hub Secret (dashboard-generated, shown once, owner-entered).
- gh api REST only; PR body -F body=@file. simple-kiri-shop dev branch
  claude/kiribati-shoppers-landing-bpvk5q (squash -> reset --hard origin/main +
  force-with-lease; "Cannot force-push" remote line is benign). mwakete-pos: fresh
  claude/<topic>-<ts> branch. gitleaks reruns each commit.
- JS/CSS auto-formatter reformats on Edit/Write -> patch via /tmp python script
  through Bash. Bash hook: <=10 seps, <=500 chars, no inline multi-stmt python.
- Owner asked for 10-100 word answers (as of late in session).

## open-questions
- Do Steps 3-4 at the Feb reminder or sooner? Migration defaults OK / start at
  Jan reminder or sooner? Want a short per-till "tick this box" card too?
