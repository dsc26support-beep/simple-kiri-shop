# Handoff — Mwakete marketplace × POS integration (WIP)
saved: 2026-12-30 ~19:35 UTC · from session_01LL4zeXbguGkxEngs6QC8bj (~670k ctx — start fresh)

## Goal
Make the existing Mwakete marketplace (mwakete.com — Google Apps Script backend + static
GitHub Pages frontend, repo dsc26support-beep/simple-kiri-shop) and Mwakete POS
(mwakete-pos.web.app — Firebase PWA, repo dsc26support-beep/mwakete-pos) ONE dependable
ecosystem: standalone-POS option + one inventory authority for connected businesses +
reliable online/physical sync. PRESERVE existing; audit before changing; PAUSE fan-out
(serialize, one stream at a time); drafts-only for spawned work (owner merges).

## In progress right now
- P0/D4 SECURITY build RUNNING: session_01QFKXAMvxgDiJu4tavYThKo (mwakete-pos, drafts-only).
  Tightens DORMANT Phase A /stores Firestore rules to the /businesses standard (role-gate
  catalogue/price writes; scope cashier sale reads) per audit D4/S2. Zero prod impact (Phase A
  flag OFF; rules don't publish on merge). Relay trig_01VBKxLvvTr6DKdJ1NhjJPzx fires 21:06 UTC;
  it'll ping owner when the PR lands (or if it hits a /stores role-field schema gap → surface,
  don't invent). Owner asked to be pinged when that PR is up.

## Next hands-on block (owner-driven; reminder trig_01RRzwCkBq3VQqtcuDxaWeWD fires 2026-12-30
   23:00 UTC = Dec 31 11am Kiribati; carries the decisions):
  (a) Deploy #286 counter storeType + #287 hub-force-AUD (owner Apps Script: clasp push →
      Deploy new version → ?action=getVersion). (b) Provision Integration Hub (owner-side,
      admin@mwakete.com; doc mwakete-pos docs/MWAKETE_HUB_PUSH_SETUP.md; NEVER paste the Secret).
  (c) Dedicated TEST store + verify integration items 1→2→3 live. (d) Then implement per the
      owner-approved decisions below, in order.

## Owner-APPROVED architectural decisions (implement smallest-safe, drafts-only, re-confirm each
   business-logic step one at a time):
  D1 Marketplace is authoritative stock owner for connected stores; POS Firestore stock = CACHE
     rebuilt from the ledger (free-tier; NOT a Cloud Function = cost).
  D2 Keep legacy absolute-count stock sync (#20) as fallback UNTIL every live till on the delta
     path (posStockSync), THEN remove (everSupported latches forward).
  D3 POS_HUB → per-store enable + keep global as master-off.
  D4 Tighten /stores Firestore rules to /businesses standard before Phase A goes live (in progress).
  D5 Keep POS trade-customer identity SEPARATE from marketplace shopper (no bridge; CEO/privacy).
  D6 Mark the Integration Outbox (#17) experimental/OFF until a documented consumer exists.
IMPLEMENTATION ORDER after verify: P0 security (D4 + audit S1/S2) → P1 inventory authority
  (D1+D2 single pathway) → D3 → item4 (minimal held-order buyer contact) → item5 (near-real-time,
  free-tier polling+outbox) → D6.

## Done / live (recent)
- Merged to marketplace main: #289 hyperlink-proposal list (docs/hyperlink-proposals.md — a LIST
  to approve; links NOT yet applied), #290 loading loader (full-page empty state = centered,
  bigger, DOTS ONLY + sr-only "Loading"/role=status a11y; inline/button/chat loaders untouched),
  #291 docs/MWAKETE-INTEGRATION-AUDIT.md + MWAKETE-INTEGRATION-MASTER-GUIDE.md (Phase-1 audit),
  #292 CLAUDE.md drafts-only rule. #274 CLOSED (was the whole dev branch — superseded by #292).
- Merged, NEED owner Apps Script DEPLOY to go live: #286 counter storeType, #287 hub-force-AUD.
- Earlier live: #46 catalogue sync-down (POS), #281/#282 messenger prefix, #283 free-pos AUD/
  Install-App, #284 login solid CTAs+Sign-Up+3 store types+Messenger FAB, #285 Inventory→Stock.
- #45 is the OWNER'S open PR (POS AUD + more) — not ours; don't touch.

## Audit headline (docs/MWAKETE-INTEGRATION-AUDIT.md on main)
Tallies A2/B15/C3/D2/E3/F3 — mostly built-but-UNVERIFIED against real devices+live backend
(why the hub+test-store verify block matters). Signed pathways solid (HMAC-SHA256, replay
window, idempotency). Risks: /stores stock integrity = client txn (rules can't enforce, S1);
/stores authz weaker than /businesses (S2→D4); LEGACY absolute-count stock path runs ALONGSIDE
delta path (the "two pathways" issue → D2); POS_HUB one global switch (→D3).

## Gotchas / dead-ends
- Spawned builds DIE on 5-hour / weekly usage limits (catalogue died 2×, D4 once) → flag owner,
  DON'T auto-retry/loop. Tell spawned builds to push the branch EARLY.
- mwakete-pos main moves FAST (owner #45) → PRs go dirty; resolve = merge main INTO the branch
  (never rebase/force-push). git fetch serves STALE main → gh api .../commits/main --jq .sha first.
- NEVER PR the shared dev branch (claude/kiribati-shoppers-landing-bpvk5q) to main (that was the
  #274 mess) — extract the intended change onto a clean branch off main.
- isBulkSeller trap: anything "≠ retailer" counts as bulk — add new store types explicitly.
- gh api REST only (no porcelain). ready_for_review / convert_to_draft via .../pulls/N/ccr/...;
  merge = PUT .../merge -f merge_method=squash -f sha=<full40>; close = PATCH pulls/N state=closed;
  comment = POST issues/N/comments -F body=@file. PR body = -F body=@file. Bash hook blocks >10
  separators or >500 chars → use scripts/Grep tool. Repo JS edits hit an auto-formatter.
- Marketplace build: npm run build (→ .min + CSP hashes); npm run build:check is the CI gate.
  Apps Script deploys are owner-side/unverifiable → give steps + ?action=getVersion, never claim.
  Cost: ALWAYS ask. NEVER handle the hub Secret. Shared dev branch: git fetch+merge before push.

## Open questions for the owner
- Apply the hyperlink links now, and which (the #289 list is proposals only)?
- Proceed with the 11am deploys (#286/#287) + hub provisioning + test-store verify?
- After D4: start P1 inventory-authority (D1+D2) implementation?

## To continue
Open a fresh session and say "continue mwakete integration handoff" (or just "continue"). The
Stop-hook also keeps .handoff/LIVE.md current as a live mirror of this.
