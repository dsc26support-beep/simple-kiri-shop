# LIVE handoff (telegraphic)
updated: 2026-12-30 ~04:05 (#284+#285 draft+green; 2 currency builds running; catalogue DIED again; hub+verify at 23:00 UTC)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app,
Firebase). Keep both functional + in sync; complete the POS↔marketplace integration.
Owner wants PINGS when each draft PR lands + a roll-up.

## next-steps (mostly automated/background)
AWAITING OWNER: (a) relaunch catalogue build? (b) is mwakete-pos #45 theirs (overlaps POS
currency)? Asked in chat.
0. CURRENCY→AUD builds BOTH RUNNING (restarted after infra blip), no PR yet. Marketplace
   session_01QFKXAL29AKGMSpoeFF2fem (simple-kiri-shop, branch claude/currency-aud-1798590942:
   AUD display + hub force-AUD, Apps Script deploy needed). POS session_01QFKXAKZoe7N6evXaHywhac
   (mwakete-pos: lock AUD + AUD display). Relay trig_0171jWKxsePCD6vbr9nwx3ew fires 05:34 UTC.
1. HUB PROVISIONING + VERIFY integration 1-3: reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires
   2026-12-30 23:00 UTC (= Dec 31 11am Kiribati). Plan: docs/pos-integration-completion-plan.md.
   NEVER paste hub Secret. item4=minimal held-order contact; item5=near-real-time free; TEST store.
2. BACKEND "counter" storeType (owner-side Apps Script): so Counter≠normalized-to-retailer
   (storeTypeOf, Admin.gs:29) + expose store profile for POS pre-fill. Owner said WAIT for the
   frontend PR (#284) first → then give deploy steps.
3. HYPERLINK PASS (not started): owner wants helper/subtitle/help/guide/support text that
   mentions another page to get a hyperlink (on best word, else end). Approach=PROPOSE A LIST
   FIRST (scan all 3 surfaces: customer+seller+admin; ~277 helper-texts/43 files), owner
   approves, then apply. NOT YET DONE.
4. LOADING dots (not started): empty-page loader = DOTS ONLY (drop "Loading"/"Please wait"
   text), centered middle, bigger (I choose size, show screenshot). Universal loader =
   loadingMessageHtml() + .loading-dots (styles.css ~2745); keep red/gold/purple color.

## state (DONE/UP)
- #284 (simple-kiri-shop, DRAFT, CI GREEN, clean): seller login solid CTAs + Sign Up + 3 store
  types (Retailer/Wholesaler/Counter) + floating Messenger FAB (store+product, when m.me set).
- #285 (simple-kiri-shop, DRAFT, CI GREEN, clean): Inventory→Stock seller rename. Build had
  marked it READY (drafts-only violation) → I converted back to draft. No merge happened.
- MERGED/live earlier: Messenger #281/#282; free-pos #283 (AUD not involved).
- CATALOGUE sync-down build DIED AGAIN: session_01QFKXALS55Q2CADTNwuHjYw NOT FOUND, no PR
  (2nd death; infra/limit). Needs relaunch — flagged to owner, not auto-retried.
- mwakete-pos #45 (branch fervent-keller, DRAFT): bundles "AUD only"+App Install+page links+
  Send Email+Connect-by-code — a DIFFERENT session's work, overlaps POS currency build. Flagged.

## decisions (why)
- Currency: AUD only BOTH sides; display "AUD 12.00"; hub force-AUD (IntegrationHub.gs ~676,
  owner-deploy); campaigns/wallet already AUD. POS locks + never sends non-AUD.
- Register 3 types Retailer/Wholesaler/Counter; backend normalizes non-wholesaler→retailer so
  Counter=retailer online until backend updated (safe). Carry-forward=Both (profile+POS).
- Integration completion = dependency order; verify on TEST store; near-real-time free-tier.
- Context huge (~420k+); owner keeps choosing "keep going". All builds drafts-only.

## gotchas
- mwakete-pos git fetch STALE: gh api .../commits/main → sha → fetch origin <sha>.
- gh api REST only; ready via .../pulls/N/ccr/ready_for_review; convert_to_draft via
  .../pulls/N/ccr/convert_to_draft; merge = PUT squash + full sha. Bash hook ≤10 seps/≤500 ch.
- Apps Script deploys owner-side/unverifiable: give steps + ?action=getVersion.
- Cost: ALWAYS ask. NEVER hub Secret. 5-hr + weekly limits can kill builds (catalogue died 2x).
- Shared dev branch claude/kiribati-shoppers-landing-bpvk5q: fetch before every push.
- Spawned builds sometimes mark PR ready despite drafts-only → check + convert_to_draft.

## open-questions
- Relaunch catalogue? #45 owner's (cancel POS currency build if so)? Merge #284/#285/#274?
  Proceed hub+verify at 23:00 UTC? Start hyperlink-list pass + loading-dots build?
