# LIVE handoff (telegraphic)
updated: 2026-12-30 ~04:55 (#46 catalogue deploy GREEN/live; #286+#287 merged, 2 Apps Script deploys PENDING owner; hub+verify 23:00 UTC)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app,
Firebase). Keep both functional + in sync; complete the POS↔marketplace integration.

## next-steps
1. OWNER-SIDE APPS SCRIPT DEPLOYS PENDING (merged to main but NOT live until deployed):
   (a) #286 "counter" storeType (marketplace Apps Script) — clasp push + Deploy new version +
   ?action=getVersion; verify Counter store saves StoreType=counter, no wholesaler email.
   (b) #287 hub force-AUD (marketplace IntegrationHub.gs) — same deploy. Can do both together.
2. HUB PROVISIONING + VERIFY integration 1-3: reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires
   2026-12-30 23:00 UTC (=Dec 31 11am Kiribati). Plan docs/pos-integration-completion-plan.md.
   NEVER paste hub Secret. item4=minimal held-order contact; item5=near-real-time free; TEST store.
3. #46 catalogue DEPLOY CONFIRMED GREEN (merge commit c5e44fd: Live deploy/build/deploy all
   success) → catalogue sync-down LIVE on mwakete-pos.web.app. Done. (main since moved to
   4ac5216 — more #45-era work, separate.)
4. HYPERLINK PASS (not started): helper/subtitle/help/guide/support text mentioning another
   page → hyperlink (best word else end). Approach=PROPOSE A LIST FIRST; surfaces customer+
   seller+admin (~277 helper-texts/43 files). Owner approves list then apply.
5. LOADING dots (not started): empty-page loader = DOTS ONLY (drop Loading/Please wait text),
   centered, bigger (I choose size+screenshot). loadingMessageHtml()+.loading-dots
   (styles.css ~2745); keep red/gold/purple.

## state (DONE/merged this block)
- #286 MERGED (abfa990): backend "counter" storeType distinct, behaves as retailer
  (isBulkSeller excludes it). NEEDS owner Apps Script deploy.
- #287 MERGED (075a1d2): marketplace prices display "AUD 12.00" (live via Pages) + hub
  force-AUD (NEEDS Apps Script deploy for the hub part).
- #46 MERGED (c5e44fd, mwakete-pos): catalogue sync-down "Import my Mwakete products" (reverse
  of Publish, SKU→barcode, idempotent). Was CONFLICTED vs #45 — I merged main into it, resolved
  mwakete-ui.js (kept BOTH: catalogue import buttons + #45 auto-add/publish checkboxes), 606/606
  tests pass, cache v61. Deploys live POS.
- Earlier merged/live: #281/#282 messenger, #283 free-pos, #284 login/3-types/Messenger,
  #285 Inventory→Stock.
- POS-currency build CANCELLED (#45 owner's covers POS AUD). #45 still owner's open PR.

## decisions (why)
- Counter stored distinct but retailer-privileged (isBulkSeller=wholesaler/distributor only).
- Currency AUD both sides; "AUD 12.00"; hub force-AUD (owner-deploy); POS AUD via #45.
- Catalogue conflict resolution = union (both init() wirings independent, kept both).
- Integration completion=dependency order; verify on TEST store; near-real-time free.
- Context huge (~500k); owner keeps "keep going". All spawned builds drafts-only.

## gotchas
- mwakete-pos main moves FAST (owner's #45) → PRs go dirty; resolve = merge main into branch,
  never force-push. git fetch STALE: gh api .../commits/main → sha.
- isBulkSeller trap: "≠retailer"=bulk; add new types explicitly.
- gh api REST only; ready/convert_to_draft via .../ccr/...; merge PUT squash+full sha. Bash hook
  ≤10 seps/≤500 ch. Apps Script deploys owner-side/unverifiable. NEVER hub Secret. Cost ALWAYS ask.
- Spawned builds may mark PR ready despite drafts-only → convert_to_draft. Catalogue died 2x
  before succeeding on 3rd launch. Shared dev branch: fetch before push.

## open-questions
- Watch #46 live-POS deploy? Merge #274? Deploy the 2 Apps Script changes now or wait?
  Proceed hub+verify 23:00 UTC? Start hyperlink-list pass + loading-dots build?
