# Handoff — docs shipped; Firebase migration planned (not started)
date: 2026-12-23 03:24 UTC
repos: simple-kiri-shop (mwakete.com) + mwakete-pos (POS PWA)
branch: claude/kiribati-shoppers-landing-bpvk5q (clean, pushed)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Google Sheet) + POS
(mwakete-pos.web.app, Firebase). This session's asks were docs/strategy, all
shipped. Next real engineering = begin the Firebase migration, weekly.

## state (all DONE + merged)
- ANDROID APK: live, signed w/ owner key; CI builds every push to main. Stable:
  github.com/dsc26support-beep/simple-kiri-shop/releases/latest/download/mwakete-pos.apk
  Full-screen via assetlinks (mwakete-pos #19). free-pos.html download buttons (#252).
- CLASP ROTATION: done+verified. Old Dec-16 cred dead; new CLASPRC_JSON in GH env
  appscript-production; Deploy Apps Script (deploy mode) confirmed live
  ?action=getVersion = 'nodiag1-2026-12-16'.
- SYSTEM MAP: docs/system-map.md (#253) + page claude.ai/artifact/BbimMSAdJha3NJ5ztkX2QW.
- FIREBASE MIGRATION ROADMAP: docs/firebase-migration-roadmap.md (#254) + page
  claude.ai/artifact/HuCfq1iAMwP41FYrq94Crw. Recommended defaults in §9.

## next-steps (nothing in flight; await owner go-ahead)
1. MIGRATION Week 1 = "the seam": a BACKEND flag in assets/js/config.js + a router
   in assets/js/api.js that can send each action to Apps Script (default) or
   Firebase. No behaviour change. Scope that PR ONLY on owner's go-ahead.
   Then: wk2 customer identity, wk3-4 catalogue, wk5 counters, wk6 chat,
   wk7+ orders/inventory. Per-domain: dual-write -> nightly parity -> canary reads
   -> stop old writes -> retire; rollback = flip flag. (full plan in the roadmap doc)
2. (Optional, offered) "Install the Android app" button inside the POS
   (mwakete-pos index.html) for Android users.

## decisions (why) — carried + new
- Direct APK + owner's private release key; self-distributed -> assetlinks
  fingerprint = owner UPLOAD key, not Play App Signing.
- Clasp: revoke FIRST then clasp login (clasp shares one OAuth app; myaccount
  revoke kills all its tokens, so revoke-then-login leaves the new token safe).
- Migration = strangler-fig behind the api.js seam; per-domain flag; Apps Script
  + Sheet stay as fallback; {ok} response contract unchanged. Hybrid logic:
  Firestore+Rules for reads, Cloud Functions+transactions for money/stock.
- Recommended defaults (owner can change): vendor step-up = existing emailed-code
  2FA once on first Firebase link to an existing store, then trust device
  (customers first, single-step); hosting = stay on GitHub Pages; cost = $0
  auto-approved, ASK before first dollar, Firebase budget alert ~$5/$20.
- Phased everything: prove live before widening; no dead links / no big-bang.

## gotchas
- POS/GCP owned by Workspace admin@mwakete.com (NOT the gmail).
- COST: always ask first (CLAUDE.md). Migration free-tier-only until approval;
  Cloud Functions that call the network need Blaze -> ask before.
- Android build CI-only (no SDK in sandbox). mwakete-pos.web.app NOT reachable
  from sandbox proxy (403) -> verify via deploy-run success, not curl.
- gh api REST only (GraphQL + gh porcelain blocked). PR ready/merge via
  gh api .../pulls/N/ccr/ready_for_review + -X PUT .../merge squash + full sha.
  Required check = gitleaks; a NEW commit re-runs it so merge 405s until green ->
  retry a few times.
- designated branch; PRs squash-merge -> after each merge restart branch from
  origin/main (git reset --soft origin/main) + force-with-lease to keep PR diffs clean.
- Bash hook: <=10 statement seps, <=500 chars, no inline multi-stmt python.
- Merges need owner's explicit OK (auto-mode classifier). Never echo clasp cred /
  keystore / base64 / passwords.

## open-questions
- Start migration Week 1 (the seam)?
- Accept the 3 recommended defaults, or change any?
- (Minor) add the in-POS "Install the Android app" button?
