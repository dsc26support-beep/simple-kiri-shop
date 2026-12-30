# LIVE handoff (telegraphic)
updated: 2026-12-30 ~10:05 (3 sessions running: hyperlink list, loading-dots, PHASE-1 integration AUDIT; 2 Apps Script deploys PENDING; hub+verify 23:00 UTC)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app, Firebase).
One connected ecosystem w/ standalone-POS option, one inventory authority for connected
businesses, reliable online+physical sync. PRESERVE existing; audit before changing.

## next-steps (PING OWNER when each PR lands; roll-up when a set is up)
1. PHASE-1 INTEGRATION AUDIT (owner's master prompt) session_01QFKXAKCNY4oFwLdBCFzFcA
   (simple-kiri-shop, READ-ONLY/doc-only). Produces docs/MWAKETE-INTEGRATION-AUDIT.md (+master
   guide if time): both-repo inventory, dependency diagram, A–F feature classification w/
   file:func evidence, inventory-ownership analysis, security notes, DECISION POINTS. NO code/
   deploy. Relay trig_01BVmJuZN6mQUfqRe9TAre4P fires 12:34 UTC. OWNER RULE: audit first, don't
   deploy; implement later in P0-P6 stages, ONE business-logic decision at a time, await answer.
2. HYPERLINK PROPOSALS list session_01QFKXAMqMa3p3zHkz37AkUv (drafts/doc-only) →
   docs/hyperlink-proposals.md (subtext sentences mentioning another page → anchor+target+
   confidence, customer+seller+admin). Relay trig_01QkNVyFRaBPWJqyEfxPnodr 11:03 UTC. LIST for
   approval; links applied in a LATER pass.
3. LOADING-DOTS build session_01QFKXAPRyTar2qFUCQWGb2B (drafts) → full-page empty loader
   centered+bigger+DOTS ONLY (sr-only "Loading"+role=status for a11y; keep red/gold/purple;
   inline/button loaders untouched; update verify-universal-loading.js). Relay
   trig_011mRujRiSoMnbD6fiyc7PPw 11:08 UTC.
4. OWNER-SIDE APPS SCRIPT DEPLOYS PENDING (merged, NOT live until deployed): #286 counter
   storeType + #287 hub force-AUD (both marketplace Apps Script). clasp push + Deploy new
   version + ?action=getVersion. Verify counter saves StoreType=counter.
5. HUB PROVISIONING + VERIFY integration items 1-3: reminder trig_01RRzwCkBq3VQqtcuDxaWeWD
   fires 2026-12-30 23:00 UTC (=Dec 31 11am Kiribati). Plan docs/pos-integration-completion-
   plan.md. NEVER paste hub Secret. TEST store.

## state (DONE/merged/live this block)
- #46 catalogue sync-down DEPLOY GREEN/live (mwakete-pos.web.app).
- #286 counter + #287 AUD-display MERGED (AUD display live via Pages; counter + hub-AUD need
  Apps Script deploy).
- Earlier live: #281/#282 messenger, #283 free-pos, #284 login/3-types/Messenger, #285
  Inventory→Stock.
- #45 is owner's open PR (POS AUD etc.). POS-currency build was cancelled (dupe of #45).

## decisions (why)
- Audit = PHASE ONE only; read-only; build on docs/pos-integration-completion-plan.md (2 modes:
  Connect-to-Mwakete vs Integration Hub push; catalogue sync-down; Phase A /stores).
- Loading loader: dots-only visually but KEEP sr-only label (a11y not silently removed).
- Hyperlink: list-first for approval, then apply.
- Counter retailer-privileged (isBulkSeller=wholesaler/distributor only). Currency AUD both sides.
- Context huge (~510k); owner keeps "keep going". All spawned sessions drafts/doc-only.

## gotchas
- mwakete-pos main moves FAST (owner's #45) → PRs go dirty; resolve=merge main into branch,
  never force-push; git fetch STALE (gh api .../commits/main→sha). Resolved #46's mwakete-ui.js
  conflict by keeping BOTH init() wirings.
- isBulkSeller trap: "≠retailer"=bulk; add new types explicitly.
- gh api REST only; ready/convert_to_draft via .../ccr/...; merge PUT squash+full sha. Bash hook
  ≤10 seps/≤500 ch. Apps Script deploys owner-side. NEVER hub Secret. Cost ALWAYS ask.
- Spawned builds may mark PR ready despite drafts-only → convert_to_draft. Builds can die on
  5hr/weekly limits. Shared dev branch: fetch before push.

## open-questions
- Audit doc location (defaulted to simple-kiri-shop/docs). Merge #274? Deploy the 2 Apps Script
  changes? Proceed hub+verify 23:00 UTC? Approve hyperlink list + loading-dots when up?
