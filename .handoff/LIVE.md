# LIVE handoff (telegraphic)
updated: 2026-12-25 (chat premade-question chips; PR #262 draft, awaiting owner merge)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Google Sheet) + POS
(mwakete-pos.web.app, Firebase). Recent asks: make dead-feeling pages
responsive (button feedback + colourful jumping-dots loader), then add premade
questions to the product/store chat to help shoppers start.

## next-steps (await owner)
1. MERGE #262 (chat chips) when owner says so — ready_for_review via
   .../pulls/262/ccr/ready_for_review, then -X PUT .../merge squash + full sha.
   After merge: restart branch from origin/main (reset --soft) + force-with-lease.
2. OWNER PROVISION hub push (docs/MWAKETE_HUB_PUSH_SETUP.md): marketplace
   POS_HUB=on + connection; POS Script Props MWAKETE_URL/CONN_ID/SECRET; POS
   setting mwaketeHubPush=true; test sale. Can't verify end-to-end from sandbox.
3. FIREBASE MIGRATION Week 1 "the seam": reminder trig_01TiiZumSCSBh4ZiHaidpWac
   fires 2027-01-23 09:00 Pacific/Tarawa into THIS session.
4. (Optional) "Install the Android app" button inside POS index.html.

## state
- CHAT CHIPS (#262 draft): empty chat state now renders 4 tap-to-send premade
  questions (available? / delivery? / MPaisa? / more photos?). Taps route through
  existing sendMessage -> same sign-in gate + delivery, NO new backend. Chips
  vanish after first message. assets/js/chat-window.js (CHAT_QUICK_QUESTIONS +
  showEmptyState) + .min.js; assets/css/styles.css .chat-quick-reply purple pill
  + .min.css. verify-chatstack 11/11, verify-chat-signin 10/10, build:check green
  (CSP unchanged, no inline scripts). 4 files +61/-4.
- DEAD-PAGE FIXES all MERGED: campaigns #256, products+orders #257/#261,
  checkout #259, stores directory #260. Loader/.btn states ALREADY exist
  site-wide; fixes wired the existing dots onto silent pressed controls.
- ANDROID APK live; CLASP rotation done (getVersion nodiag1-2026-12-16).
- DOCS: system-map.md (#253,#255), firebase-migration-roadmap.md (#254).
  Artifacts: map claude.ai/artifact/BbimMSAdJha3NJ5ztkX2QW (v2), roadmap
  claude.ai/artifact/HuCfq1iAMwP41FYrq94Crw (v2).
- HUB WIRED (mwakete-pos): #20 backend HMAC signer, #21 frontend opt-in push
  (mwaketeHubPush off by default), #22 setup doc. 443/443 POS tests.

## decisions (why)
- Chat chips reuse sendMessage (not a new endpoint) so sign-in/delivery/de-dupe
  logic stays single-sourced; chips are tap-to-send, not auto-fill, so the
  shopper still chooses to send. Styled with existing purple tokens for zero CSP
  churn.
- Hub push signed server-side (secret never in browser/Git); off by default.
- Migration defaults: strangler-fig behind api.js seam; per-domain flag;
  Firestore+Rules reads, Functions+txns for money/stock; customers first;
  stay on GitHub Pages; $0 auto-approved, ask before any paid.

## gotchas
- POS/GCP owned by admin@mwakete.com (NOT the gmail). Cost: ALWAYS ask first.
- mwakete-pos.web.app NOT reachable from sandbox (403) -> verify via deploy runs.
- gh api REST only (no GraphQL/porcelain). PR body: use -F body=@file (the -f
  @file does NOT expand). ready/merge via .../pulls/N/ccr/ + -X PUT squash + full
  sha. gitleaks re-runs each commit -> merge 405s until green, retry.
- Both repos squash-merge -> after merge restart branch from origin/main
  (reset --soft origin/main) + force-with-lease. Dev branch
  claude/kiribati-shoppers-landing-bpvk5q; mwakete-pos use fresh claude/<topic>.
- JS/CSS auto-formatter mass-reformats on Edit/Write -> edit repo JS/CSS via
  /tmp python patch script run through Bash. npm run build -> build:check; CSP
  unchanged for JS/CSS-only edits. Bash hook: <=10 seps, <=500 chars, no inline
  multi-stmt python.

## open-questions
- Merge #262 now? Provision hub push now or later? Migration defaults OK / start
  at reminder or sooner?
