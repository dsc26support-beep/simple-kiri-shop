# LIVE handoff (telegraphic)
updated: 2026-12-30 ~19:30 (#289/#290/#291/#292 MERGED; #274 closed(superseded); P0/D4 rules build DIED on 5hr limit—owner: relaunch?)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app, Firebase).
One connected ecosystem w/ standalone-POS option, one inventory authority for connected
businesses, reliable online+physical sync. PRESERVE existing; audit before changing. PAUSE fan-out.

## next-steps
1. AWAITING OWNER: relaunch the P0/D4 security build? It DIED on the 5-hour limit (reset 14:00
   UTC, now past) with NO PR pushed (branch claude/stores-rules-harden-1798628927, unpushed).
   Scope: tighten DORMANT Phase A /stores Firestore rules to /businesses standard (role-gate
   catalogue/price writes, scope cashier sale reads) per audit D4/S2. Zero prod impact. Don't
   auto-retry — owner said flag not loop.
2. NEXT HANDS-ON BLOCK (reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires 2026-12-30 23:00 UTC = Dec 31
   11am Kiribati): (a) deploy #286 counter + #287 hub-AUD (owner Apps Script: clasp push+Deploy+
   ?action=getVersion); (b) provision Integration Hub (NEVER paste Secret; doc mwakete-pos
   docs/MWAKETE_HUB_PUSH_SETUP.md); (c) TEST store + verify integration items 1→2→3; (d) then
   implement per owner-approved decisions D1-D6 in P0→P1→… order. Reminder carries the decisions.
3. IMPLEMENTATION ORDER (owner-approved, after verify): P0 security (D4 /stores rules + S1/S2) →
   P1 inventory authority (D1 marketplace-authoritative + POS cache from ledger; D2 keep legacy
   stock path until all tills on delta then remove) → D3 per-store POS_HUB → item4 held-order
   buyer contact → item5 near-real-time free → D6 mark Integration Outbox experimental/off.
4. HYPERLINKS: list merged (#289, docs/hyperlink-proposals.md). APPLY-links pass = LATER (not
   started). Owner approves which links before applying.

## state (DONE/merged/live)
- MERGED to main this block: #289 hyperlink list, #290 loading-dots (centered/bigger/dots-only+
  a11y sr-only label; inline/button loaders untouched), #291 audit + MASTER-GUIDE docs, #292
  CLAUDE.md drafts-only rule (clean extraction of #274's intent). #274 CLOSED (was whole dev
  branch, 10 files, conflicting — superseded by #292).
- Earlier live: #46 catalogue (POS), #281/#282 messenger, #283 free-pos, #284 login/3-types/
  Messenger, #285 Inventory→Stock. #286 counter + #287 hub-AUD MERGED but NEED Apps Script deploy.
- #45 owner's open PR (POS AUD etc.).

## decisions (why)
- Owner approved ALL 6 audit decisions (D1 marketplace-authoritative stock/POS=cache, free-tier;
  D2 keep legacy path until tills migrated; D3 per-store POS_HUB; D4 tighten /stores rules; D5
  keep POS vs marketplace customers separate; D6 Outbox experimental/off). Decide one-at-a-time
  before each business-logic change; smallest safe drafts-only steps; owner merges.
- Audit=Phase One read-only (done). Pause fan-out; serialize; flag-don't-loop on build deaths.

## gotchas
- Builds DIE on 5hr/weekly limits (catalogue 2x, D4 once) → flag owner, don't auto-retry.
- #274 lesson: never PR the shared dev branch to main; extract intended change to a clean branch.
- mwakete-pos main moves FAST (owner #45) → PRs dirty; resolve=merge main in, never force-push;
  git fetch STALE (gh api .../commits/main→sha). isBulkSeller trap "≠retailer"=bulk.
- gh api REST only; ready/convert_to_draft via .../ccr/...; merge PUT squash+full sha; close PR
  via PATCH state=closed; comment via issues/N/comments -F body=@file. Bash hook ≤10 seps/≤500ch.
  Apps Script deploys owner-side. NEVER hub Secret. Cost ALWAYS ask. Shared dev branch: fetch
  before push. Spawned builds may mark PR ready despite drafts-only → convert_to_draft.

## open-questions
- Relaunch P0/D4 rules build? Deploy #286/#287 + provision hub at 11am? Fresh session for
  integration workstream (this one ~520k)? Apply hyperlink links (which ones)?
