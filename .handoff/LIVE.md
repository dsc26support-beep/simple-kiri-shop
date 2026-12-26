# LIVE handoff (telegraphic)
updated: 2026-12-26 04:54 (Phase A build DONE -> PR #24 draft/green; categories build still running; holding for both pings)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Sheet) + POS (mwakete-pos.web.app,
Firebase). Now: building Firebase Phase A (central multi-tenant vendor onboarding,
free tier) in a spawned cloud session.

## next-steps
1. TWO cloud build sessions running (report to THIS parent session_01LL4zeXbguGkxEngs6QC8bj;
   check via get_session / list_sessions(children:true)). This session is being
   KEPT OPEN to relay their pings to the owner:
   a. PHASE A: session_01QFKXAMEudxvEB7dkSfGn4J — DONE/idle. Opened mwakete-pos
      PR #24 (draft, CI green, mergeable, branch claude/firebase-phase-a-17982466164048).
      Review + owner merges. Don't enable for a real vendor without owner OK.
   b. CATEGORIES: session_01QFKXAM7JVQR3owwSJNTz4i — STILL RUNNING (pushing POS
      branch). Marketplace side committed onto the SHARED dev branch
      claude/kiribati-shoppers-landing-bpvk5q (commit 2c51db9) -> expect a
      marketplace PR + a mwakete-pos PR. Owner wants a ping when BOTH done.
   When a PR lands: review, owner merges.
2. HUB PUSH Steps 3-4 (owner-side): reminder trig_018kChvPxdjp8CNdEWyhke6F fires
   2027-02-25 09:00 Pacific/Tarawa. Tick POS Settings toggle per device + test sale.
3. FIREBASE MIGRATION Week 1 reminder trig_01TiiZumSCSBh4ZiHaidpWac fires
   2027-01-23 09:00 Pacific/Tarawa.
4. (Optional) "Install Android app" button in POS index.html.

## state
- running: Phase A build session_01QFKXAMEudxvEB7dkSfGn4J (opus, mwakete-pos; first
  try session_01QFKXANBEA3nVeEDfXoGgHS died on shared 5-hr limit, ARCHIVED, relaunched).
- running: categories build session_01QFKXAM7JVQR3owwSJNTz4i (opus, simple-kiri-shop
  checkout; adds mwakete-pos itself). Two draft PRs expected.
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
- NEW IDEA raised by owner (not yet built): CATALOGUE SYNC-DOWN — a vendor who
  already listed products on mwakete.com then adopts the POS has no one-click
  import. Hub push is only POS->marketplace today. Proposed: a one-time "Import my
  Mwakete products" POS-onboarding step seeding the POS catalogue from the
  vendor's marketplace listings, matched by SKU/barcode (same ids the hub uses);
  then hub push keeps stock synced. Free-tier; pairs with categories + Firebase
  onboarding. Offered to spec+build in a session; owner has not said go yet.
