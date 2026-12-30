# LIVE handoff (telegraphic)
updated: 2026-12-30 ~23:00 (HUB BLOCK IN PROGRESS: #286/#287 Apps Script DEPLOYED by owner; provisioning fresh hub connection — awaiting test-store-vs-main choice; POS Edit-btn build running)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app, Firebase).
One connected ecosystem w/ standalone-POS option, one inventory authority for connected
businesses, reliable online+physical sync. PRESERVE existing; audit before changing. PAUSE fan-out.

## next-steps
HUB BLOCK LIVE (owner hands-on; 23:00 reminder trig_01RRzwCkBq3VQqtcuDxaWeWD DELETED — doing it now):
- Step1 DONE: owner deployed marketplace Apps Script (brings in #286 counter + #287 hub-AUD).
  Still to verify #286 behaviourally (register a Counter test store → Owners sheet StoreType=counter).
- Step2 IN PROGRESS: provision FRESH hub connection. owner/integrations.html wizard: Connect a
  system → name → Create connection → copy Connection ID (conn_…, owner pastes to me) + Secret
  (shown ONCE, goes into POS backend, NEVER in chat). Needs POS_HUB=on first. AWAITING owner
  answer: connect from a fresh TEST store (recommended, register as Counter) vs main store.
- Step3 NEXT: POS's own Apps Script Script Properties MWAKETE_URL + MWAKETE_CONN_ID +
  MWAKETE_SECRET, re-deploy POS backend. Step4: POS app mwaketeHubPush=true. Then test sale →
  Connected + stock drops = verifies items 1-3 + #287 AUD.
- POS EDIT-BTN build running: session_01QFKXAKaJtb9j1LsF4iwEr6 (mwakete-pos, drafts-only; shrink
  Products Edit btn to Remove's size). Relay trig_01HyjLnzHJSNEhoTxBUPvfaG ~00:13 UTC.
- #257 (simple-kiri-shop) owner asked to merge but it's ALREADY MERGED (Dec 25) — told owner.
- Named prepare-handoff saved: .handoff/20261230-1935-mwakete-integration.md + Drive.
0. D4 /stores-rules: relaunched build opened draft PR #51 (mwakete-pos, branch
   claude/stores-rules-harden-1798659217) — OWNER CLOSED IT UNMERGED. Parked; nothing deployed.
   Do NOT reopen/rebuild unless owner asks. (Relay trig_01VBKxLvvTr6DKdJ1NhjJPzx fired/done.)
   Branch: owner decided LEAVE AS-IS (harmless). (Note: this session CANNOT delete branches —
   proxy 403 on gh api DELETE git/refs/heads/*; owner would use the PR "Delete branch" button.)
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
- CANNOT delete branches from this session: proxy 403 on gh api DELETE git/refs/heads/* (owner
  deletes via PR "Delete branch" button).

## open-questions
- Relaunch P0/D4 rules build? Deploy #286/#287 + provision hub at 11am? Fresh session for
  integration workstream (this one ~520k)? Apply hyperlink links (which ones)?
