# LIVE handoff (telegraphic)
updated: 2026-12-30 ~00:25 (free-pos #283 MERGED/live; 3 build PRs cooking; integration plan locked; hub+verify tomorrow)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app,
Firebase). Keep both functional + in sync; complete the POS↔marketplace integration.

## next-steps (mostly automated/background)
PING OWNER when each draft PR lands; send a ROLL-UP when all 3 are up (owner asked). 3 relays:
0. CATALOGUE sync-down (mwakete-pos) build session_01QFKXALS55Q2CADTNwuHjYw — relay
   trig_01Q5VLBtdp4Dhw6YEd2WVrKq fires 00:39 UTC. (relaunch; prior died on weekly limit.)
1. OWNER-LOGIN/store UI build session_01QFKXAMaPv2HtG3bEWS2VTF (simple-kiri-shop) — relay
   trig_01UF2xpHkxNVYBZb53fqr96D 01:15 UTC. Scope: Log In solid buttons + Sign Up + consistent
   signed-in btns; Register 3 types (Retailer/Wholesaler/Counter); floating Messenger btn above
   chat FAB on store.html+product.html (shown when store has m.me handle).
2. INVENTORY→STOCK rename build session_01QFKXAJoHE5wZqM7of8HF9N (simple-kiri-shop) — relay
   trig_012jVht6L1n8ArkMFt51USNi 01:49 UTC. Rename seller-visible "Inventory"→"Stock"
   (owner-nav + owner/inventory*.html + JS + help); keep URLs/code/admin.
3. HUB PROVISIONING + VERIFY 1-3: reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires 2026-12-30
   23:00 UTC (= Dec 31 11am Kiribati). Provision Integration Hub (owner-side) → set up TEST
   store → verify integration items 1→2→3 → then build item4, item5. Plan:
   docs/pos-integration-completion-plan.md. NEVER paste hub Secret in chat.
4. BACKEND "counter" storeType: owner-side Apps Script change needed so Counter isn't
   normalized to retailer (storeTypeOf, Admin.gs:29) + expose store profile for POS pre-fill.
   Owner said WAIT for the frontend PR first. Then give deploy steps.

## state (DONE + merged, recent)
- MESSENGER prefix #281 + spacing #282 LIVE on mwakete.com.
- FREE-POS #283 MERGED (889d3cd): "Forever Free for Everyone", single Install App btn → PWA
  (mwakete-pos.web.app), removed "Open in browser" btns, swept "sellers"→"everyone" copy.
  (.apk link removed from that page — flagged to owner.)
- INTEGRATION AUDIT done (both repos). Two modes: Connect-to-Mwakete (mwakete.js, items 1&2,
  no hub) vs Integration Hub push (mwakete-push.js + IntegrationHub.gs, item 3, needs hub on).

## decisions (why)
- Integration completion = DEPENDENCY ORDER not 1→5. item4=minimal (buyer name+contact on POS
  held order only, privacy-safe); item5=near-real-time FREE-tier (polling+outbox, no paid
  infra); verify on a dedicated TEST store (not live vendor). Items 1-3 are VERIFICATION
  (need hub provisioned + test store + owner hands) → paired with tomorrow's session.
- Register Store 3 types: Retailer / Wholesaler / Counter (dropped "/Distributor"). Backend
  normalizes non-wholesaler→retailer, so Counter saved as retailer until backend updated —
  frontend ships safe (Counter acts as retailer online). Carry-forward=Both (profile + POS).
- Messenger btn: floating, above chat FAB, only when store has m.me handle.
- Context very large (~320k); owner chose "keep going". Builds spawned drafts-only to keep
  parent context lean + reviewable PRs.

## gotchas
- mwakete-pos git fetch STALE: gh api .../commits/main → sha → git fetch origin <sha>.
- gh api REST only; PR body -F body=@file; ready/merge via .../pulls/N/ccr/ready_for_review +
  PUT merge squash + full sha. Bash hook ≤10 seps/≤500 chars. Repo JS edits auto-formatter.
- Apps Script deploys owner-side/unverifiable: give steps + ?action=getVersion, never claim.
- Cost: ALWAYS ask. NEVER handle hub Secret. Weekly limit reset Dec 29 23:00 UTC (fresh quota;
  catalogue build v1 had died on it). Account was near 7-day warning.
- Shared dev branch claude/kiribati-shoppers-landing-bpvk5q: fetch before every push.

## open-questions
- Merge #274 (drafts-only CLAUDE rule)? Merge the 3 cooking PRs once reviewed? Proceed with
  hub provisioning + verify tomorrow (reminder will confirm)?
