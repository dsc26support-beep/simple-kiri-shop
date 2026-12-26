# LIVE handoff (telegraphic)
updated: 2026-12-26 01:03 (Firebase Phase A BUILD running in cloud session; plan+decisions merged)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Sheet) + POS (mwakete-pos.web.app,
Firebase). Now: building Firebase Phase A (central multi-tenant vendor onboarding,
free tier) in a spawned cloud session.

## next-steps
1. CHECK build session: get_session session_01QFKXAMEudxvEB7dkSfGn4J (claude-code-
   remote MCP). Builds in mwakete-pos per docs/firebase-phase-a-onboarding.md ->
   DRAFT PR when done. It reports to the PARENT session_01LL4zeXbguGkxEngs6QC8bj,
   NOT a fresh session -> poll get_session / list_sessions(children:true). When PR
   lands: review, owner merges. Do NOT enable for a real vendor without owner OK.
2. HUB PUSH Steps 3-4 (owner-side): reminder trig_018kChvPxdjp8CNdEWyhke6F fires
   2027-02-25 09:00 Pacific/Tarawa. Tick POS Settings toggle per device + test sale.
3. FIREBASE MIGRATION Week 1 reminder trig_01TiiZumSCSBh4ZiHaidpWac fires
   2027-01-23 09:00 Pacific/Tarawa.
4. (Optional) "Install Android app" button in POS index.html.

## state
- running: build cloud session session_01QFKXAMEudxvEB7dkSfGn4J (opus, mwakete-pos).
  First try session_01QFKXANBEA3nVeEDfXoGgHS died on shared 5-hr limit (0 progress),
  ARCHIVED; relaunched after reset.
- done+merged: Phase A PLAN #264 + decisions #265 (docs/firebase-phase-a-onboarding.md).
  Hub push code live both sides (#20/#21/#22, marketplace nodiag1-2026-12-16); POS
  toggle #23 merged+deployed; provisioning Steps 1-2 owner-done; connect guide #263
  + page claude.ai/artifact/PwA3wnH8Cf1QExDsf6Qbv2; chat chips #262; dead-page fixes
  #256/#257/#259/#260/#261; APK; clasp.
- prior full handoffs: .handoff/20261226-0008-* and -0100-* (+ Drive copies).

## decisions (why)
- PHASE A defaults (owner-approved): vendor identity = INVITE CODES; hub push STAYS
  on Apps Script in Phase A ($0, -> Function in Phase B); PILOT owner's own shop
  first then a friendly vendor.
- Onboarding = central ownership, Firebase multi-tenant (vendor=document), NOT
  per-vendor Sheets. Phase A FREE (Firestore+Rules+client txns, no Functions);
  Blaze deferred to Phase B. ASK before anything paid.
- Hub push: server-side signed; secret only in Script Props; match by SKU/barcode/
  variant never name; cash=paid, card/mobile=recorded.

## gotchas
- *** CROSS-SESSION SendMessage FROM THIS CLOUD SESSION IS BLOCKED (credential only
  valid for own work). Can't nudge a sibling session -> relaunch fresh, or owner
  resumes in app. ***
- *** mwakete-pos LOCAL git fetch serves STALE origin/main. gh api .../commits/main
  -> sha -> git fetch origin <sha> -> branch off FETCH_HEAD. fresh cloud clone is
  fine. simple-kiri-shop fetches fine. ***
- POS/GCP owned by admin@mwakete.com (NOT gmail). Cost: ALWAYS ask.
- script.google.com + mwakete-pos.web.app NOT reachable from sandbox -> owner-side;
  verify Firebase deploys via Actions run. NEVER handle the hub Secret.
- gh api REST only; PR body -F body=@file; ready/merge via .../pulls/N/ccr/
  ready_for_review + PUT squash + full sha; "Cannot force-push" line benign.
- simple-kiri-shop squash-merge -> reset --hard origin/main + force-with-lease;
  mwakete-pos fresh claude/<topic>-<ts> branch.
- JS/CSS auto-formatter reformats on Edit/Write -> patch via /tmp python script
  through Bash. Bash hook: <=10 seps, <=500 chars, no inline multi-stmt python.
- Owner prefers short (10-100 word) chat answers.

## open-questions
- Review + merge the build's draft PR when it lands? Enable owner's-shop pilot
  (owner action in Firebase)? Hub Steps 3-4 at Feb reminder or sooner?
