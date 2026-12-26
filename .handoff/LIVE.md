# LIVE handoff (telegraphic)
updated: 2026-12-26 (clean-up tool deployed, owner to run the preview; NOTHING erased)

## goal
Owner: website + POS functional and in sync; tills linked safely for all stores. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Clean-up tool live (#278, apps-script/CleanUp.gs, docs/clean-up.md), owner chose "Delete everything for good". Owner runs cleanUpStep1_Preview in the Apps Script editor and sends the store list (no personal details).
2. Go through the list with the owner BEFORE step 2: any paid order or a store they do not know = stop. Step 2 and 3 are the owner's to run. After step 2: check the site is empty and admin can sign in.
3. Owner to report the till's "Cloud copy" line (rules published 26 Dec per owner, not verified) and whether the PIN worked.
4. Do NOT link a till before the clean-up: links and matched products go with the stores. Test with a new store after.
5. Google sign-in on a phone (#271). Offered, not asked: a screen to read other tills' logs.

## state
- live: backend cleanup1-2026-12-26, version 115 (run 52003406714, confirmed) = repo, 59 files
- live: POS #25-#32 + #24, cache v52. Site: #268, #269, #271, sw v265
- #30: PBKDF2 PINs, "Forgot the PIN?" by account password. #31: restored records pending, cloud copy read when a re-send is refused, sync in rounds of 200
- #24 (vendor sign-up, central stores): merged 26 Dec 06:34 UTC from the owner's GitHub account, NOT by this session. Flag off by default. Owner told, not yet confirmed.
- #32 verified: 549 unit, 71 rules (emulator), 29 browser suites, real sync code against new and earlier rules. #24 merged into it.
- unverified: live site by hand, real till, real printer, live cloud, whether live rules = main's rules, firebase-cloud e2e (cannot run here)

## decisions (why)
- Erase: preview + backup first, because this session cannot see the Sheet (not in the connected Google account), so "all mine or tests" is unchecked. Advised hiding stores instead (Status -> expired, reversible, StoreExpiry.gs); owner may still choose it.
- Tool design: steps 1-3 run by the owner only; photos are a separate later step because Cloudinary deletes cannot be undone; refuses if data changed since the preview; keeps the admin's Owners row or the owner is locked out.
- No store delete existed in the backend: product delete only archives, admin can suspend (revokes sessions, emails the seller).
- #32 differs from mwakete-pos#2: one refused entry is passed over (lost answer + new person on a shared till would block the log for good); marker kept per business (another business must not get the earlier one's entries); administrator role left out (not live).
- Log copy runs with FirebaseBackend only, not #24's stores backend (no audit support there).
- #31: #2's version alone would get genuine sales refused (other writer, or mwakete notes on the sale) and drop them from reports.
- mwakete-pos#2 stays open. Left in it: administrator role, per-product customer prices, compact till, phone home screen, 16 categories (compare with #28).
- One-time code swapped for a per-till key: no secret to copy, one till removable alone.
- Tills send deltas with ids, never counts. Matched products take the online count. Each variety = one POS product.

## gotchas
- Every till must be updated: older POS versions send whole counts. Below v50 upgraded PINs are unreadable.
- Previews (pr-NN .web.app) hit the REAL store: do not link or publish there.
- After a restore the OWNER must sync first: a cashier cannot read others' records, so they are refused on that till.
- POS_HUB is one global switch.
- Sheet copy holds personal data and does not copy Script Properties. Real sales may need their invoices kept for tax.
- clasp invalid_grant = owner renews env secret CLASPRC_JSON. Never secrets in chat. Any cost: ASK.
- Site browser suites: servers on 8099 and 8100, 4 at a time, about 11 minutes; re-run a failure alone.
- Formatter rewrites whole JS files on Edit/Write: patch with a script.
- Other sessions push to and merge in the same repos: fetch before every push.
- Bash hook: <=10 separators, <=500 chars, no inline Python; use scratchpad scripts. gh api REST only.
- Clean-up undo: Sheet version history after step 2 (tills relink, keys removed). A new backend tab must go on one of CleanUp.gs's two lists (test-cleanup.js fails otherwise).

## open-questions
- simple-kiri-shop#279 (task list + this file) is an open draft: merge on the owner's ask.
- Is any store or order in the preview real?
- Did the owner mean to merge mwakete-pos#24, and pilot it?
