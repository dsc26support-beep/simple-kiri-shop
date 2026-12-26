# handoff: firebase-phase-a-build-running
project: mwakete-marketplace (repo: simple-kiri-shop; POS repo: mwakete-pos)
type: code (+ apps-script backend, Firebase POS)
generated: 2026-12-26 01:00
goal: Mwakete marketplace (mwakete.com — GitHub Pages + Apps Script + Sheet) and
POS (mwakete-pos.web.app — Firebase PWA). Now: Firebase Phase A build (central
multi-tenant vendor onboarding, free tier) is RUNNING in a cloud session.

## next-steps  <!-- resume here -->
1. CHECK the Phase A build session: get_session session_01QFKXAMEudxvEB7dkSfGn4J
   (claude-code-remote MCP). It builds in mwakete-pos per docs/firebase-phase-a-
   onboarding.md and will open a DRAFT PR. NOTE: it reports completion to the
   PARENT session (session_01LL4zeXbguGkxEngs6QC8bj), NOT to this fresh session —
   so poll get_session / list_sessions(children:true), don't wait for a ping here.
   When its draft PR appears: review, then owner merges (gh api ccr ready + PUT
   squash + full sha). Do NOT enable for a real vendor without owner OK.
2. HUB PUSH Steps 3-4 (owner-side): reminder trig_018kChvPxdjp8CNdEWyhke6F fires
   2027-02-25 09:00 Pacific/Tarawa. Tick POS Settings toggle per device + test sale.
3. FIREBASE MIGRATION Week 1 reminder trig_01TiiZumSCSBh4ZiHaidpWac fires
   2027-01-23 09:00 Pacific/Tarawa.
4. (Optional) "Install Android app" button in POS index.html.

## state
- done: Phase A PLAN + decisions merged (#264, #265). docs/firebase-phase-a-
  onboarding.md records the 3 decisions.
- running: build cloud session session_01QFKXAMEudxvEB7dkSfGn4J (model opus,
  mwakete-pos, tags firebase/phase-a). First attempt session_01QFKXANBEA3nVeEDfXoGgHS
  died on the shared 5-hr usage limit (zero progress) and was ARCHIVED; relaunched
  after reset.
- done earlier: hub push code live both sides (#20/#21/#22, marketplace nodiag1-
  2026-12-16); POS toggle #23 merged+deployed; provisioning Steps 1-2 owner-done;
  connect guide #263 + page claude.ai/artifact/PwA3wnH8Cf1QExDsf6Qbv2; chat chips
  #262; dead-page fixes #256/#257/#259/#260/#261; APK; clasp rotation.
- prior full handoff: .handoff/20261226-0008-pos-hub-firebase-phase-a.md + Drive.

## decisions  <!-- carried forward + new -->
- PHASE A defaults (owner-approved 2026-12-26): vendor identity = INVITE CODES;
  hub push STAYS on Apps Script in Phase A ($0, moves to Function in Phase B);
  PILOT owner's own shop first then a friendly vendor.
- Vendor onboarding = central ownership under Mwakete, Firebase multi-tenant (one
  backend, vendor=document), NOT per-vendor Sheets. Phase A FREE (Firestore+Rules+
  client txns, no Functions); Blaze deferred to Phase B. ASK before anything paid.
- Hub push: server-side signed in POS backend; secret only in Script Props, never
  browser/Git/chat; match by SKU/barcode/variant never name; cash=paid,
  card/mobile=recorded.

## gotchas
- *** CROSS-SESSION SendMessage FROM THIS CLOUD SESSION IS BLOCKED (auth: credential
  only valid for own work). Can't nudge a sibling session; relaunch a fresh one
  instead, or owner resumes it in the app. ***
- *** mwakete-pos LOCAL git fetch serves STALE origin/main. Use gh api
  .../commits/main for sha -> git fetch origin <sha> -> branch off FETCH_HEAD.
  (A fresh cloud clone gets true main.) simple-kiri-shop fetches fine. ***
- POS/GCP owned by admin@mwakete.com (NOT gmail). Cost: ALWAYS ask.
- script.google.com + mwakete-pos.web.app NOT reachable from sandbox -> owner-side
  + verify Firebase deploys via Actions run. NEVER handle the hub Secret.
- gh api REST only; PR body -F body=@file; ready/merge via .../pulls/N/ccr/
  ready_for_review + PUT squash + full sha; "Cannot force-push" line benign.
- simple-kiri-shop squash-merge -> reset --hard origin/main + force-with-lease;
  mwakete-pos fresh claude/<topic>-<ts> branch.
- JS/CSS auto-formatter reformats on Edit/Write -> patch via /tmp python script
  through Bash. Bash hook: <=10 seps, <=500 chars, no inline multi-stmt python.
- Owner prefers short (10-100 word) chat answers.

## git
- branch: claude/kiribati-shoppers-landing-bpvk5q
- uncommitted: clean (this handoff pending commit)
- recent: 193660f decisions #265; a0b3dd8 Phase A plan #264; connect guide #263

## open-questions
- Build session: review + merge its draft PR when it lands? Enable owner's-shop
  pilot (needs owner action in Firebase)? Hub Steps 3-4 at Feb reminder or sooner?
