# LIVE handoff (telegraphic)
updated: 2026-12-26 07:00 UTC (POS activity log copy = mwakete-pos#32, draft, owner asked to merge)

## goal
Owner: website + POS functional and in sync; tills linked safely for all stores. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. mwakete-pos#32 (activity log copy to the cloud, cache v52): merge ONLY on the owner's ask, once checks pass. Then update TASKS.md.
2. After #32: owner publishes `firestore.rules` from main (Firebase console > Firestore > Rules). Workflow deploys hosting only, never rules. File also holds the #24 stores rules. Give exact steps.
3. Owner tests: unlock a till with current PIN (#30), small sale syncs (#31), link a till with a code + sale lowers online count, printer page, Google sign-in on a phone (#271).
4. Offered, not asked: a screen to read other tills' logs.

## state
- live: backend postill1-2026-12-26 = repo, 58 of 58 files identical (check run 51907853873)
- live: POS #25-#31 + #24, cache v51. Site: #268, #269, #271, sw v265
- #30: PBKDF2 PINs, "Forgot the PIN?" by account password. #31: restored records pending, cloud copy read when a re-send is refused, sync in rounds of 200
- #24 (vendor sign-up, central stores): merged 26 Dec 06:34 UTC from the owner's GitHub account, NOT by this session. Flag off by default. Owner told, not yet confirmed.
- #32 verified: 549 unit, 71 rules (emulator), 29 browser suites, real sync code against new and earlier rules. #24 merged into it.
- unverified: live site by hand, real till, real printer, live cloud, whether live rules = main's rules, firebase-cloud e2e (cannot run here)

## decisions (why)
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
- clasp invalid_grant = owner renews env secret CLASPRC_JSON. Never secrets in chat. Any cost: ASK.
- Site browser suites: servers on 8099 and 8100, 4 at a time, about 11 minutes; re-run a failure alone.
- Formatter rewrites whole JS files on Edit/Write: patch with a script.
- Other sessions push to and merge in the same repos: fetch before every push.
- Bash hook: <=10 separators, <=500 chars, no inline Python; use scratchpad scripts. gh api REST only.

## open-questions
- Merge mwakete-pos#32? Did the owner mean to merge #24, and pilot it?
