# LIVE handoff (telegraphic)
updated: 2026-12-30 ~10:35 (3 sessions DONE → PRs #291 audit, #289 hyperlinks, #290 loading-dots all up draft; nothing running; next=11am deploys+hub block)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app, Firebase).
One connected ecosystem w/ standalone-POS option, one inventory authority for connected
businesses, reliable online+physical sync. PRESERVE existing; audit before changing.

## next-steps
NOTHING RUNNING now (all 3 spawned sessions completed/archived). PAUSE new spawns (owner's plan).
1. REVIEW #291 PHASE-1 AUDIT (draft, docs-only): docs/MWAKETE-INTEGRATION-AUDIT.md +
   MWAKETE-INTEGRATION-MASTER-GUIDE.md. Tallies A2/B15/C3/D2/E3/F3 (mostly built-but-UNVERIFIED
   vs live). Signed pathways solid (HMAC, replay window, idempotency). Phase-2 RISKS: /stores
   stock integrity = client txn (rules can't enforce); /stores authz weaker than /businesses;
   LEGACY absolute-count stock path runs ALONGSIDE delta path (the "two pathways" issue); POS_HUB
   = 1 global switch. Owner reviewing; offered to extract decision points (esp. inventory
   authority). Note: audit couldn't see pos-integration-completion-plan.md (it's on dev branch
   not main — harmless).
2. #289 hyperlink proposals (draft, docs-only, CI green): docs/hyperlink-proposals.md = list for
   APPROVAL; links applied in a LATER pass.
3. #290 loading-dots (draft, CI green): full-page empty loader centered+bigger+dots-only+a11y.
4. NEXT HANDS-ON BLOCK (reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires 2026-12-30 23:00 UTC = Dec 31
   11am Kiribati; updated to cover all of): (a) deploy #286 counter + #287 hub-AUD (owner Apps
   Script: clasp push+Deploy+?action=getVersion); (b) provision Integration Hub (NEVER paste
   Secret); (c) TEST store + verify integration items 1→2→3; (d) review audit + DECIDE inventory-
   authority question FIRST (marketplace-authoritative+POS-deltas vs POS-authoritative-push);
   (e) then item4 (held-order buyer contact) + item5 (near-real-time free). "If owner started a
   fresh session, defer to it."
5. Owner recommended doing integration workstream in a FRESH session (this one ~520k). Handoff
   current so a fresh "continue" picks it up; this session is backstop + relays.

## state (DONE/merged/live)
- #46 catalogue sync-down LIVE (mwakete-pos.web.app). #286 counter + #287 AUD-display MERGED
  (AUD display live via Pages; counter + hub-AUD NEED Apps Script deploy).
- Live earlier: #281/#282 messenger, #283 free-pos, #284 login/3-types/Messenger, #285
  Inventory→Stock.
- #45 owner's open PR (POS AUD etc.). All 3 relay triggers for #289/#290/#291 DELETED (relayed).

## decisions (why)
- Owner approved: PAUSE fan-out, finish in-flight, next block = deploys+hub+verify+audit review
  in a fresh session; decide inventory-authority BEFORE P1 build. Audit=Phase One only, read-only.
- Loading: dots-only visually but KEEP sr-only label (a11y). Hyperlink: list-first.
- Counter retailer-privileged (isBulkSeller=wholesaler/distributor only). Currency AUD both sides.

## gotchas
- mwakete-pos main moves FAST (owner #45) → PRs go dirty; resolve=merge main into branch, never
  force-push; git fetch STALE (gh api .../commits/main→sha).
- isBulkSeller trap "≠retailer"=bulk. gh api REST only; ready/convert_to_draft via .../ccr/...;
  merge PUT squash+full sha. Bash hook ≤10 seps/≤500 ch. Apps Script deploys owner-side. NEVER
  hub Secret. Cost ALWAYS ask. Spawned builds may mark PR ready despite drafts-only →
  convert_to_draft. Builds die on 5hr/weekly limits. Shared dev branch: fetch before push.

## open-questions
- Extract audit decision points now or let owner read first? Merge #289/#290/#274? Deploy the 2
  Apps Script changes? Proceed 11am deploys+hub block? Fresh session for integration?
