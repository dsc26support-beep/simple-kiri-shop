# LIVE handoff (telegraphic)
updated: 2026-12-27 (owner reports the erase DONE, all 3 steps, backup deleted; next: admin back in + test data)

## goal
Owner: website + POS functional and in sync. Now: erase all stores/records of mwakete.com, load the test data, test everything, then real sellers. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Owner says cleanUpStep1-3 all ran fine and the backup copy is deleted (no log seen; not verified from here). Which version ran step 2 is unknown.
2. Awaiting from the owner: stores page empty? admin opened (new account with the admin email -> seller portal -> second code)? If "no store": empty CustomerId on the ADMIN row, Owners tab.
3. Then: different email, store named exactly "Nei Recharge", island/village + pick-up on, run addTestProducts (TestData.gs) until 150. Later removeTestProducts, before real sellers.
4. Then by hand with the owner: real order on a phone incl. both emails, Google sign-in, one real till linked with a code + online count, printer, till's "Cloud copy" line + PIN.
5. Old Pos* and Meetings tabs: owner may delete by hand; no backup copy any more, only version history.

## state
- live: backend cleanup2-2026-12-27, version 116 (run 52011127027, confirmed). Site sw v265. POS #25-#32 + #24, cache v52, firestore.rules published by the owner (not verified)
- erased (owner's word, 27 Dec). Recoverable: rows via Sheet version history, backup + Drive files in the bin for 30 days; Cloudinary photos gone. Before: 7 stores, 577 rows, 45 orders (24 under none of the 7), 1 paid at Nei Recharge. Owner: all mine or tests.
- tested 27 Dec: journey from empty 145/145 (tests/verify-journey.js), website 172, backend 91, POS 549 unit + 71 rules + 29 browser. 3 first-run failures = busy machine or my copy without build tools; pass alone.
- unverified: live site by hand, real email, Google sign-in, real till/printer/phone, live cloud

## decisions (why)
- #279: clean-up erases Mwakete accounts, and admin signs in through one. actionOwnerFromCustomer matches CustomerId first and email only for unlinked rows, so the ADMIN row must be untied. Test signs in as admin after the erase.
- Test products: cards show the description by design, all 150 had the same one, so the description now starts with the item.
- Clean-up runs by the owner only: this session cannot see the Sheet. Photos are a separate later step.
- #24 (vendor sign-up) merged from the owner's GitHub account, not by this session; flag off. Owner not yet confirmed.
- mwakete-pos#2 stays open: administrator role, per-product customer prices, compact till, phone home screen, 16 categories.
- Tills send deltas with ids, never counts. Per-till key from a one-time code.

## gotchas
- brandsync.e2e (POS) fails under load: the test's own check lands while the debounced one runs and is skipped. Test race, till retries by itself.
- Order rooms: only the seller can cancel. Invoices: seller switches them on and the buyer asks for one.
- Every till must be updated; below v50 upgraded PINs are unreadable. After a restore the OWNER syncs first. Previews (pr-NN .web.app) hit the REAL store.
- A new backend tab must go on one of CleanUp.gs's two lists. Undo of step 2: Sheet version history; tills relink.
- clasp invalid_grant = owner renews env secret CLASPRC_JSON; the login lasted about 16 h on 26 Dec, probably Google Workspace session control (not confirmed). So: check and deploy right after a renewal. Never secrets in chat. Any cost: ASK.
- Browser suites: servers on 8099 and 8100, 4 at a time, about 25 minutes with other work running.
- Formatter rewrites whole JS files on Edit/Write: patch with a script. Fetch before every push. Bash hook: <=10 separators, <=500 chars. gh api REST only.

## open-questions
- simple-kiri-shop#280 (task list + this file): draft, merge on the owner's ask.
- Google Cloud session control in the Admin console: owner to say what it is set to; do not advise a longer time without weighing security.
- Did the owner mean to merge mwakete-pos#24?
