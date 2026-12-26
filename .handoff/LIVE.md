# handoff: pos-stock-sync-ready
project: simple-kiri-shop
type: code (+ POS repo mwakete-pos)
generated: 2026-12-26 04:25 UTC

## goal
Owner: "I want the website and associated pos to be functional". mwakete.com (Apps Script + Sheet) + POS (mwakete-pos repo, Firebase).

## next-steps  <!-- resume here -->
1. mwakete-pos#25: asked owner to merge, NOT answered. Merge to main = live POS deploy.
2. After merge: owner checks on a real till (steps in .claude/TASKS.md); Publish once only if a listing lost its price.
3. Website: 16/172 browser tests failed in a sweep, none re-run alone. Start `gis is not defined`. List: 20261226-0322-site-pos-health-check.md.
4. Live check: update_environment add_allowed_hosts mwakete.com, www.mwakete.com, mwakete-pos.web.app (not sent yet).
5. Reminders: Firebase migration 23 Jan 2027 (trig_01TiiZumSCSBh4ZiHaidpWac); hub push steps 3-4 25 Feb (trig_018kChvPxdjp8CNdEWyhke6F).

## state
- done: simple-kiri-shop #264, #265, #266 merged; backend live = nodiag1-2026-12-16
- wip: mwakete-pos#25 draft, branch claude/pos-online-stock-sync, preview check green
- wip: simple-kiri-shop#267 draft (TASKS.md + this file)
- wip: mwakete-pos#24 Phase A build, draft, flag OFF
- verified: POS unit 468/468; browser 27/28 (firebase-cloud needs Firebase; failed before change too); one uncommitted browser run, real POS vs real backend sources in memory, passed
- unverified: live site, live POS

## decisions (why)
- Owner 26 Dec: online order lowers POS count too; replaces "POS count wins" (it undid online sales).
- mergeStock keeps last agreed online count per product; pending count saved before send, so a lost reply is not applied twice.
- Publish = create/repair only: old one sent no varieties, backend deleted price + stock of live listings, sync then set POS price 0.
- Hub push pauses while account link on (else sale taken off twice); only sales after switch-on.
- POS-only fix; backend change avoided (manual deploy).
- Phase A: invite codes; free Spark; hub push stays on Apps Script; pilot owner's shop first. Central multi-tenant, not per-vendor Sheets.
- Hub secret only in Script Props; match SKU/barcode/variant, never name.

## gotchas
- Until #25 merged: do NOT press Publish in the POS.
- Online stock drops at Fulfilled, not at order placed. First sync after update: POS count wins once.
- Left open: order fulfilled between read and send can be overwritten (needs backend change); hub push sends no refunds (account link carries them).
- #24 also edits sync.js, index.html, service-worker (v44; #25 = v45): expect conflicts.
- mwakete-pos fetch once served stale main: compare gh api commits/main.
- POS/GCP owned by admin@mwakete.com. Any cost: ASK. Never handle the hub Secret.
- gh api REST only. Bash hook: <=10 separators, <=500 chars; use scratchpad scripts. Formatter reformats on Write.
- PR 25 preview (mwakete-pos--pr-25-zwsxigzd.web.app, 7 days) talks to the REAL store: look only, no connect / publish / sync.
- Check-in trig_01DenkcwzSQMkycnv6XqfTJk belongs to the old session (04:42 UTC).
- Owner prefers short answers.

## open-questions
- Merge mwakete-pos#25?
- #258 out of date (Firebase sign-in is deployed): close? mwakete-pos #24, #2: merge, keep or close?
