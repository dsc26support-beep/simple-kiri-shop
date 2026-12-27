# LIVE handoff (telegraphic)
updated: 2026-12-27 (security advice given; owner asked: prepare the code-side fixes? and merge #280?)

## goal
Owner: website + POS functional and in sync. Now: erase all stores/records of mwakete.com, load the test data, test everything, then real sellers. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. simple-kiri-shop#280 (live check workflow + notes, draft): merge ONLY on the owner's ask.
2. Awaiting: admin opened (new account with the admin email -> seller portal -> second code)? If "no store": empty CustomerId on the ADMIN row, Owners tab. Live store list is empty (checked 27 Dec), so the erase worked.
3. Then: different email, store named exactly "Nei Recharge", island/village + pick-up on, run addTestProducts (TestData.gs) until 150. Later removeTestProducts, before real sellers.
4. Then by hand with the owner: real order on a phone incl. both emails, Google sign-in, one real till linked with a code + online count, printer, till's "Cloud copy" line + PIN.
5. Old Pos* and Meetings tabs: owner may delete by hand; no backup copy any more, only version history.

6. Security (owner wants it as hard to break as possible): recommendations given in chat, details NOT here because this repo is public. If yes: PRs for exact versions of deploy tools and actions, dependency alerts, a way to report security problems, POS App Check wiring (off until tested). Owner's own part: account 2-step verification, repo rules, email policy (only after checking that real order emails pass), spreadsheet sharing, weekly backups.
7. Owner decisions, always ask: Cloudflare in front of the site, DNSSEC, paid independent security test.

## state
- live: backend cleanup2-2026-12-27, version 116 (run 52011127027, confirmed). Site sw v265. POS #25-#32 + #24, cache v52, firestore.rules published by the owner (not verified)
- erased (owner's word, 27 Dec). Recoverable: rows via Sheet version history, backup + Drive files in the bin for 30 days; Cloudinary photos gone. Before: 7 stores, 577 rows, 45 orders (24 under none of the 7), 1 paid at Nei Recharge. Owner: all mine or tests.
- tested 27 Dec: journey from empty 145/145 (tests/verify-journey.js), website 172, backend 91, POS 549 unit + 71 rules + 29 browser. 3 first-run failures = busy machine or my copy without build tools; pass alone.
- tested 27 Dec, second round: live site + backend + POS 66/66 from GitHub (run 52022179384), Google's sign-in window opens; 269 backend actions by outsiders + harmful text 40/40; two tills + real backend sources 20/20 (about 5 s to follow a sale); accessibility 87 page views, 3 minor.
- unverified: real emails, a finished Google sign-in, real till/printer, POS cloud account (rules published by the owner)

## decisions (why)
- #279: clean-up erases Mwakete accounts, and admin signs in through one. actionOwnerFromCustomer matches CustomerId first and email only for unlinked rows, so the ADMIN row must be untied. Test signs in as admin after the erase.
- Test products: cards show the description by design, all 150 had the same one, so the description now starts with the item.
- Clean-up runs by the owner only: this session cannot see the Sheet. Photos are a separate later step.
- #24 (vendor sign-up) merged from the owner's GitHub account, not by this session; flag off. Owner not yet confirmed.
- mwakete-pos#2 stays open: administrator role, per-product customer prices, compact till, phone home screen, 16 categories.
- Tills send deltas with ids, never counts. Per-till key from a one-time code.
- Security order: accounts and settings first. Code held up (269 actions tried by outsiders), so the likelier way in is a login that can deploy or open the data.

## gotchas
- brandsync.e2e (POS) fails under load: the test's own check lands while the debounced one runs and is skipped. Test race, till retries by itself.
- mwakete.com and script.google.com are unreachable here, but GitHub runners reach them: use Actions > Live check (tests/live/live-check.js, read-only; runner's own Chrome, Playwright cannot install a browser there).
- Online orders show on tills as "held", stock drops at handover (by design). Live backend answers in 1-4 s.
- Order rooms: only the seller can cancel. Invoices: seller switches them on and the buyer asks for one.
- Every till must be updated; below v50 upgraded PINs are unreadable. After a restore the OWNER syncs first. Previews (pr-NN .web.app) hit the REAL store.
- A new backend tab must go on one of CleanUp.gs's two lists. Undo of step 2: Sheet version history; tills relink.
- clasp invalid_grant = owner renews env secret CLASPRC_JSON; the login lasted about 16 h on 26 Dec, probably Google Workspace session control (not confirmed). So: check and deploy right after a renewal. Never secrets in chat. Any cost: ASK.
- Browser suites: servers on 8099 and 8100, 4 at a time, about 25 minutes with other work running.
- Formatter rewrites whole JS files on Edit/Write: patch with a script. Fetch before every push. Bash hook: <=10 separators, <=500 chars. gh api REST only.
- dns.google was added to this environment's allowed hosts on 27 Dec (owner approved), for DNS checks.

## open-questions
- Offered, not asked: keyboard scrolling for the order-room list and an admin list.
- Google Cloud session control in the Admin console: owner to say what it is set to; do not advise a longer time without weighing security.
- Did the owner mean to merge mwakete-pos#24?
