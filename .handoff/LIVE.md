# LIVE handoff (telegraphic)
updated: 2026-12-27 (test data not loaded yet: the live store has another name than Nei Recharge)

## goal
Owner: website + POS functional, in sync, and as hard to break into as possible. Erase done; now test data, tests by hand, then real sellers. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. addTestProducts refused: no store called "Nei Recharge". Told the owner: if the 1 live store is their own test store, put its name in TestData.gs line 20 (editor), run again until 150; if it is a real seller's, make a separate Nei Recharge store. Awaiting: store name + whose, log, does admin open (if "no store": empty CustomerId on the ADMIN row, Owners tab).
   Once named: change TEST_DATA_STORE_NAME in the repo (+ test-testdata.js), else the next deploy undoes the editor change and removeTestProducts looks in the wrong store.
2. Awaiting owner: are the POS changes by other sessions theirs (#36, #37 live; #33, #34, #39 open)? Not made here.
3. Then by hand: real order on a phone incl. both emails, finished Google sign-in, one real till linked with a code, printer, till's "Cloud copy" line + PIN.
4. Owner's security part: details only in chat (this repo is public). Accounts first, then repo and deploy settings, email policy only after real order emails are seen to pass, weekly Sheet backups.
5. Offered, not asked: fix SMS app publishing; test Dependabot PRs mwakete-pos#38, #40; keyboard scrolling for two lists; POS App Check numbers before enforcing.
6. Owner decisions, always ask: Cloudflare in front, DNSSEC, paid independent security test.

## state
- live: backend cleanup2-2026-12-27, version 116. Site sw v265, main 8005f70 (#280). POS cache v54, main b041bfa (#35)
- #280 + mwakete-pos#35: deploy tools from lock files (.github/deploy-tools, npm ci, no install scripts), actions pinned to commits, Dependabot monthly, security.txt, Live check workflow. POS live deploy with the pinned tool worked; clasp proven in check mode only.
- live check 66/66 after the merge (run 52049567097). security.txt on the live site not looked at yet.
- red after merge, not from the pinning: "Android app" cannot replace the asset of release android-latest (releases now immutable), old SMS APK of 25 Nov stays. Dependabot could not open its PR for /.github/deploy-tools here (clasp 3).
- erased: rows only in Sheet version history; backup + Drive files in the bin 30 days; Cloudinary photos gone.
- tested 27 Dec: journey 145, website 172, backend 91, POS 549 + 71 rules + 29 browser, outsiders 40/40, two tills 20/20.
- unverified: real emails, finished Google sign-in, real till/printer, POS cloud account

## decisions (why)
- Pinned because @latest tools ran with deploy rights: a hacked release would have gone live by itself.
- clasp 2.5.0 kept: its high finding needs a malicious script project, we pull only our own; 3.x is a major change, try separately.
- App Check: site key is in the code since 26 Nov; not enforced. Enforcing unseen could block real tills.
- Clean-up unties the ADMIN row from the erased account (#279), else admin is locked out.
- mwakete-pos#2 stays open: administrator role, per-product customer prices, compact till, phone home screen, 16 categories.
- Tills send deltas with ids, never counts. Per-till key from a one-time code.

## gotchas
- Other sessions push to and merge in both repos: fetch before every push. mwakete-pos#24 was merged that way too, flag off.
- mwakete.com and script.google.com unreachable here: use Actions > Live check (read-only).
- clasp invalid_grant = owner renews env secret CLASPRC_JSON; lasted about 16 h on 26 Dec. Deploy right after a renewal. Never secrets in chat. Any cost: ASK.
- Previews (pr-NN .web.app) hit the REAL store. After a restore the OWNER syncs first. Below v50 upgraded PINs are unreadable.
- Online orders show on tills as "held" until handover. Only the seller can cancel in order rooms.
- A new backend tab must go on one of CleanUp.gs's two lists.
- brandsync.e2e fails under load (test race). Site browser suites: servers on 8099 + 8100, 4 at a time.
- Formatter rewrites whole files on Edit/Write: patch with a script. Bash hook: <=10 separators, <=500 chars. gh api REST only.

## open-questions
- Google Cloud session control in the Admin console: what is it set to?
