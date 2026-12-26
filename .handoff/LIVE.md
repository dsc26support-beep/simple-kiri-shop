# LIVE handoff (telegraphic)
updated: 2026-12-26 (Phase A plan+decisions merged #264/#265; BUILD queued as task card task_0abf66b2, fresh session)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Sheet) + POS (mwakete-pos.web.app,
Firebase). Recent: wire POS<->marketplace hub push (done); plan Firebase migration
first slice = central vendor onboarding (free tier).

## next-steps
1. #264 + #265 MERGED (plan + decisions). BUILD queued as a spawn_task card
   (task_0abf66b2, "Build Firebase Phase A") for the owner to launch as a FRESH
   session (machine or cloud). If owner can't find the card, offer to launch a
   cloud session directly. The card's prompt carries full spec + all gotchas.
2. BUILD Firebase Phase A — per docs/firebase-phase-a-onboarding.md. Target repo
   = mwakete-pos. Free Spark only, no Blaze. A1 data model+Rules+emulator tests,
   A2 FirestoreBackend adapter behind seam (flag off), A3 invite-code onboarding,
   A4 transactional stock, A5 pilot owner's shop. ASK before anything paid.
3. HUB PUSH Steps 3-4 (owner-side): reminder trig_018kChvPxdjp8CNdEWyhke6F fires
   2027-02-25 09:00 Pacific/Tarawa. Tick POS Settings toggle per device + test sale.
4. FIREBASE MIGRATION Week 1 reminder trig_01TiiZumSCSBh4ZiHaidpWac fires
   2027-01-23 09:00 Pacific/Tarawa.
5. (Optional) "Install Android app" button in POS index.html.

## state (DONE + merged)
- Hub push CODE live both sides (marketplace in nodiag1-2026-12-16; mwakete-pos
  #20/#21/#22 merged, main 120005d). POS Settings TOGGLE #23 merged+deployed.
- Provisioning Steps 1-2 owner-reported done; Steps 3-4 deferred to Feb reminder.
- Docs: connect guide #263 (docs/pos-connect-guide.md) + page
  claude.ai/artifact/PwA3wnH8Cf1QExDsf6Qbv2; Phase A plan #264
  (docs/firebase-phase-a-onboarding.md); decisions update #265 (draft).
- Full handoff doc: Drive Claude Handoffs/simple-kiri-shop/
  20261226-0008-pos-hub-firebase-phase-a + repo .handoff/ same name.
- Earlier: chat chips #262; dead-page fixes #256/#257/#259/#260/#261; APK; clasp.

## decisions (why)
- PHASE A (owner-approved defaults 2026-12-26): vendor identity = INVITE CODES
  owner issues (curated, paste-one-code; not open email signup); hub push STAYS on
  Apps Script in Phase A ($0; moves to Function in Phase B); PILOT owner's own shop
  first then a friendly vendor.
- Vendor onboarding = central ownership under Mwakete, Firebase multi-tenant (one
  shared backend, vendor=document), NOT per-vendor Sheets/Apps Script. Phase A free
  (Firestore+Rules+client txns, no Functions); Blaze deferred to Phase B.
- Hub push: server-side signed in POS backend; secret only in Script Props, never
  browser/Git/chat; off by default; match by SKU/barcode/variant never name;
  cash=paid, card/mobile=recorded.

## gotchas
- *** mwakete-pos LOCAL CLONE git fetch serves STALE origin/main. Use gh api
  .../commits/main for sha -> git fetch origin <sha> -> branch off FETCH_HEAD.
  simple-kiri-shop fetches fine. ***
- POS/GCP owned by admin@mwakete.com (NOT gmail). Cost: ALWAYS ask.
- script.google.com + mwakete-pos.web.app NOT reachable from sandbox -> owner-side
  + verify Firebase deploys via Actions run. NEVER handle the hub Secret.
- gh api REST only; PR body -F body=@file; ready/merge via .../pulls/N/ccr/
  ready_for_review + PUT merge squash + full sha; "Cannot force-push" line benign.
- simple-kiri-shop squash-merge -> reset --hard origin/main + force-with-lease;
  mwakete-pos fresh claude/<topic>-<ts> branch.
- JS/CSS auto-formatter reformats on Edit/Write -> patch via /tmp python script
  through Bash. Bash hook: <=10 seps, <=500 chars, no inline multi-stmt python.
- Owner prefers short (10-100 word) chat answers.

## open-questions
- Merge #265? Build Phase A now (fresh session) or at the Jan reminder? Hub Steps
  3-4 at Feb reminder or sooner?
