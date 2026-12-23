# LIVE handoff (telegraphic)
updated: 2026-12-23 (Integration Hub now wired to POS; system-map updated, PR #255 open)

## goal
Recurring theme: Mwakete marketplace (mwakete.com) + POS (mwakete-pos.web.app).
Latest asks were documentation/strategy, not code. All shipped.

## state (all DONE this session)
- ANDROID APK: live, signed w/ owner key, CI builds every push to main. Stable
  link github.com/dsc26support-beep/simple-kiri-shop/releases/latest/download/
  mwakete-pos.apk. Full-screen via assetlinks (mwakete-pos #19). Download buttons
  on free-pos.html (#252). All merged + live.
- CLASP ROTATION: done + verified (old Dec-16 cred dead; new CLASPRC_JSON in GH
  env appscript-production; ran Deploy Apps Script deploy mode -> getVersion
  'nodiag1-2026-12-16' confirmed).
- SYSTEM MAP: docs/system-map.md (#253, merged) + page
  claude.ai/artifact/BbimMSAdJha3NJ5ztkX2QW.
- FIREBASE MIGRATION ROADMAP: docs/firebase-migration-roadmap.md (#254, merged)
  + page claude.ai/artifact/HuCfq1iAMwP41FYrq94Crw. Strangler-fig, weekly,
  free-tier-only. Recommended defaults now in §9.

## next-steps (nothing in flight; await owner)
1. MIGRATION Week 1 = "the seam": BACKEND flag in config.js + router in api.js,
   everything still -> Apps Script (no behaviour change). Scope that PR only on
   owner's go-ahead. Then wk2 identity (customers), wk3-4 catalogue, wk5
   counters, wk6 chat, wk7+ orders/inventory. Each: dual-write->parity->canary
   reads->stop old writes->retire; rollback=flip flag.
2. (Optional, offered) "Install the Android app" button inside the POS
   (mwakete-pos index.html).

## decisions (migration, recommended defaults — owner can change)
- Strangler-fig behind the api.js seam; per-domain flag; Apps Script + Sheet
  stay as fallback; {ok} contract unchanged. Hybrid logic: Firestore+Rules for
  reads, Cloud Functions+transactions for money/stock.
- Vendor step-up auth: on first Firebase link to an EXISTING store, require the
  existing emailed-code 2FA once then trust device (customers first, single-step).
- Hosting: stay on GitHub Pages for now.
- Cost: $0 auto-approved, ASK before first dollar; Firebase budget alert ~$5/$20.

## gotchas
- POS/GCP owned by Workspace admin@mwakete.com (NOT the gmail).
- Anything with cost: ALWAYS ask first (CLAUDE.md). Migration is free-tier-only
  until explicit approval; Cloud Functions that call out need Blaze -> ask.
- gh api REST only (GraphQL/porcelain blocked). PR ready/merge via
  .../pulls/N/ccr/ + -X PUT .../merge squash + full sha. Required check=gitleaks;
  a new commit re-runs it, so merge may 405 until green -> retry.
- designated branch; PRs squash-merge -> after each merge restart branch from
  origin/main (reset --soft) + force-with-lease; keeps PR diffs clean.
- Bash hook: <=10 seps, <=500 chars, no inline multi-stmt python.
- Merges need owner's explicit OK. Never echo clasp cred / keystore.

## reminder set
- One-shot reminder trig_01TiiZumSCSBh4ZiHaidpWac "Start Firebase migration
  (Week 1 — the seam)" fires 2027-01-23 09:00 Pacific/Tarawa (2027-01-22 21:00Z)
  INTO THIS session. Flagged to owner: if this session is archived by then the
  wake may not land; offered to switch to a fresh-session fire — awaiting answer.

## note
- INTEGRATION HUB NOW WIRED to the POS (this session). mwakete-pos: #20 backend
  signer (type:"mwakete_push" -> HMAC-signs -> posPush; secret in Script
  Properties), #21 frontend push on sync (opt-in flag mwaketeHubPush, off by
  default, idempotent), #22 docs/MWAKETE_HUB_PUSH_SETUP.md. 443/443 tests pass.
  Off until owner provisions: marketplace POS_HUB=on + connection, MWAKETE_URL/
  CONN_ID/SECRET on POS backend, mwaketeHubPush=true. System map updated
  (docs/system-map.md PR #255 open; artifact v2). Shared-account path still
  Phase-0 only.

## open-questions
- Owner: start migration Week 1 (the seam)? Accept the 3 recommended defaults or
  change any?
- Keep the reminder bound to this session, or switch to a fresh session?
