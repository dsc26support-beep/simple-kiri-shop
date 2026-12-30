# LIVE handoff (telegraphic)
updated: 2026-12-30 ~04:15 (#284+#285 MERGED/live; backend counter steps given; mkt-currency+catalogue building; hub+verify 23:00 UTC)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app,
Firebase). Keep both functional + in sync; complete the POS↔marketplace integration.
Owner wants PINGS when each draft PR lands.

## next-steps (mostly automated/background)
0. MKT CURRENCY→AUD build session_01QFKXAL29AKGMSpoeFF2fem (simple-kiri-shop, branch
   claude/currency-aud-1798590942: "AUD 12.00" display + hub force-AUD, Apps Script deploy
   needed) + CATALOGUE sync-down RELAUNCH #2 session_01QFKXAKFy64vhBw5awJuqi1 (mwakete-pos,
   free-tier). BOTH running, no PR yet. Relay trig_0171jWKxsePCD6vbr9nwx3ew fires 05:34 UTC
   (checks both; convert_to_draft if a build marks ready).
1. HUB PROVISIONING + VERIFY integration 1-3: reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires
   2026-12-30 23:00 UTC (=Dec 31 11am Kiribati). Plan docs/pos-integration-completion-plan.md.
   NEVER paste hub Secret. item4=minimal held-order contact; item5=near-real-time free; TEST store.
2. BACKEND "counter" steps DELIVERED to owner (chat). 3 Apps Script edits: Admin.gs storeTypeOf
   (+counter), Admin.gs isBulkSeller (=wholesaler/distributor ONLY — critical so counter stays
   retail-privileged), Auth.gs ~L428 notify wholesaler/distributor only. Optional Contacts.gs
   map. Owner-side deploy (clasp/editor)+?action=getVersion. OFFERED to put edits in a draft PR
   (awaiting owner yes/no). Profile already exposed to owner session → POS pre-fill is POS-side.
3. HYPERLINK PASS (not started): helper/subtitle/help/guide/support text mentioning another
   page → hyperlink (best word, else end). Approach=PROPOSE A LIST FIRST; surfaces=customer+
   seller+admin (~277 helper-texts/43 files). Owner approves list, then apply.
4. LOADING dots (not started): empty-page loader = DOTS ONLY (drop Loading/Please wait text),
   centered, bigger (I choose size+screenshot). loadingMessageHtml() + .loading-dots
   (styles.css ~2745); keep red/gold/purple color.

## state (DONE/merged)
- #284 MERGED (9e40c92): seller login solid CTAs + Sign Up + 3 store types (Retailer/Wholesaler/
  Counter) + floating Messenger FAB (store+product when m.me set). LIVE on mwakete.com.
- #285 MERGED (6e5e917): Inventory→Stock seller rename. LIVE.
- Earlier merged: Messenger #281/#282, free-pos #283.
- POS-currency build CANCELLED (interrupted+archived) — #45 is owner's and covers POS AUD.
- mwakete-pos #45 (owner's, branch fervent-keller): AUD + App Install + page links + Send Email
  + Connect-by-code. Owner's own session — not ours.
- CATALOGUE died twice before (infra/limit); relaunched #2 (04:07).

## decisions (why)
- Counter type: stored distinct but behaves as RETAILER online (isBulkSeller excludes it) so it
  doesn't get wholesaler privileges/verification. Frontend already ships Counter (saved as
  retailer until this deploy). Carry-forward=Both; profile fields already in owner session.
- Currency AUD only both sides; display "AUD 12.00"; hub force-AUD (owner-deploy); POS AUD via #45.
- Integration completion=dependency order; verify on TEST store; near-real-time free-tier.
- Context huge (~480k); owner keeps choosing "keep going". All builds drafts-only.

## gotchas
- isBulkSeller trap: "≠retailer"=bulk, so new types must be added to isBulkSeller explicitly.
- mwakete-pos git fetch STALE: gh api .../commits/main → sha → fetch origin <sha>.
- gh api REST only; ready .../pulls/N/ccr/ready_for_review; convert_to_draft .../ccr/convert_to_draft;
  merge PUT squash+full sha. Bash hook ≤10 seps/≤500 ch. Apps Script deploys owner-side.
- Cost ALWAYS ask. NEVER hub Secret. 5hr/weekly limits kill builds. Spawned builds may mark PR
  ready despite drafts-only → convert_to_draft. Shared dev branch: fetch before push.

## open-questions
- Open the draft PR for the counter Apps Script edits? Merge mkt-currency + catalogue when up?
  Merge #274? Proceed hub+verify 23:00 UTC? Start hyperlink-list pass + loading-dots build?
