# LIVE handoff (telegraphic)
updated: 2026-12-25 (POS mwaketeHubPush toggle built -> PR mwakete-pos#23 draft; hub provisioning Steps 1-2 owner-reported done)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Sheet) + POS (mwakete-pos.web.app,
Firebase). Now: finish switching ON the POS->marketplace Integration Hub push
(one-time owner provisioning) and give owners a UI toggle instead of a console cmd.

## next-steps
1. MERGE mwakete-pos#23 when owner says (CI running). Toggle "Send in-store sales
   to my Mwakete online store" in POS Settings, reads/writes mwaketeHubPush. After
   merge: no branch-restart needed (fresh branch). Then owner ticks it per device.
2. HUB PROVISIONING (owner-side; sandbox CANNOT do/verify — script.google.com +
   seller dashboard + POS app all unreachable here):
   - Step1 DONE (owner said): marketplace POS_HUB=on + "Mwakete POS" connection
     made (conn_ + Secret). Verify on mwakete.com/owner/integrations.html: if it
     shows "Connected systems" + "Connect a system" btn, POS_HUB=on took; if
     "Not switched on yet", it didn't.
   - Step2 DONE (owner said): POS backend Script Props MWAKETE_URL/CONN_ID/SECRET.
     MWAKETE_URL = https://script.google.com/macros/s/AKfycby70Y4gCJtA5g2-4hKjdKoAxSJG22T0Tm_9bgup4fmPyid8YVdoYr23BbkB6Nh-kaSn/exec
     (public, = storefront APPS_SCRIPT_URL). Secret owner-only, never in chat.
   - Step3: set mwaketeHubPush=true. Console now (POSDB.put("settings",{key:
     "mwaketeHubPush",value:true}) on the selling device) OR tick the #23 toggle
     after merge. Per-device (IndexedDB).
   - Step4 verify: test sale -> marketplace POS & Integrations flips Connected +
     activity + stock drop. Matches by SKU/barcode/variant, never name.
   AWAITING owner: merge #23? / do Step3+4.
3. FIREBASE MIGRATION Week 1 "the seam": reminder trig_01TiiZumSCSBh4ZiHaidpWac
   fires 2027-01-23 09:00 Pacific/Tarawa into THIS session.
4. (Optional) "Install the Android app" button inside POS index.html.

## state (DONE + merged)
- CHAT CHIPS #262 MERGED (main 862fb3b), Pages auto-deployed.
- DEAD-PAGE FIXES merged: #256 campaigns, #257/#261 products+orders, #259
  checkout, #260 stores dir.
- ANDROID APK live; CLASP rotation done (getVersion nodiag1-2026-12-16).
- HUB CODE both sides merged & LIVE: marketplace IntegrationHub.gs + posPush (in
  live ver nodiag1, landed #227); mwakete-pos #20 signer, #21 frontend push, #22
  doc -> all merged to mwakete-pos main (37de108). 444 POS tests w/ #23.

## decisions (why)
- Toggle: label.check in settingsForm; boolean in settings store; SW cache
  v43->v44 so clients get new shell. No push behaviour change (still off unless
  setting true + Google backend). Secret stays in POS backend, never UI/Git.
- No cost anywhere (Apps Script+Sheets only) -> no approval gate.
- Migration defaults: strangler-fig behind api.js seam; per-domain flag;
  Firestore+Rules reads, Functions+txns money/stock; customers first; stay on
  GitHub Pages; $0 auto-approved, ask before paid.

## gotchas
- *** mwakete-pos LOCAL CLONE origin/main IS STALE (proxy-caches an old ref;
  stuck at #18 fc4773e). git fetch returns stale; gh api shows TRUE main
  37de108. To branch off real main: gh api .../commits/main for sha, then
  git fetch origin <sha> (fetch-by-sha works), branch off FETCH_HEAD. Do NOT
  trust `git rev-parse origin/main` in that repo. ***
- POS/GCP owned by admin@mwakete.com (NOT the gmail). script.google.com +
  mwakete-pos.web.app NOT reachable from sandbox -> provisioning all owner-side.
- NEVER handle the hub Secret (dashboard-generated, shown once, owner-entered).
- gh api REST only; PR body -F body=@file. simple-kiri-shop dev branch
  claude/kiribati-shoppers-landing-bpvk5q (squash-merge -> reset --hard
  origin/main + force-with-lease). mwakete-pos: fresh claude/<topic>-<ts> branch.
- JS/CSS auto-formatter reformats on Edit/Write -> patch via /tmp python script
  through Bash. Bash hook: <=10 seps, <=500 chars, no inline multi-stmt python.

## open-questions
- Merge mwakete-pos#23? Do Step3 via console now or wait for toggle? Migration
  defaults OK / start at reminder or sooner?
