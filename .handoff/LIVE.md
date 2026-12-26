# LIVE handoff (telegraphic)
updated: 2026-12-26 06:45 UTC (POS safer backup restore live)

## goal
Owner: website + POS functional and in sync; tills linked safely for all stores. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Owner: link one real till with a code (mwakete.com > POS & Integrations > Add a till), test sale, Fulfilled test, printer test page. Await result.
2. Owner: phone check of customer-login.html (guest button stays still, real Google sign-in works).
3. Owner: unlock a real till with the current PIN after #30. Decisions: mwakete-pos#24 pilot? rest of mwakete-pos#2 (activity log in the cloud, administrator role, customer prices, screens)?

## state
- live: backend postill1-2026-12-26 = repo, 58 of 58 files identical (check run 51907853873)
- live: POS #25-#31, cache v51 (#31 = restored records pending, cloud copy checked on refusal, sync in rounds of 200; #30 = PBKDF2 PINs + "Forgot the PIN?" by account password). Site: #268, #269, #271, sw v265
- #271: Google button's place held on sign-in (guest link dropped 62px); sw matches pages ignoring "?" so store/product pages open offline; CSP allows accounts.google.com/gsi/style
- #272: tools/compare-appscript.sh compares .js downloads with .gs repo files; stops on live-only files or empty download
- verified: 172/172 site browser suites (verify-chevron failed under load, test fixed, then 4/4 in parallel); POS 492 unit, 27 browser suites
- unverified: live site by hand, real till, real printer, real Google sign-in after #271
- mwakete-pos#24: draft, flag off, main merged in, cache v49: now behind live v51, needs main merged in

## decisions (why)
- 16 failing suites: 4 real site faults fixed, rest out-of-date tests or Google's own frame error (second Google host blocked here). Google kept out of 7 suites via tests/lib/no-google.js, so the jump got its own check.
- #272 kept apart from #271: owner's merge approval covered the website fixes only.
- One-time code swapped for a per-till key: no secret to copy, one till removable alone. posTill rows: stock + name/logo only.
- Tills send deltas with ids, never counts. Matched products take the online count. Each variety = one POS product.
- mwakete-pos#2 NOT closed: unshipped finished work. Its approval-PIN guard was already live, not repeated. #258 closed (outdated).

## gotchas
- Every till must be updated: older POS versions send whole counts.
- Previews (pr-NN .web.app) hit the REAL store: do not link or publish there.
- After a restore the OWNER must sync first: a cashier cannot read others' records, so they are refused on that till.
- POS_HUB is one global switch.
- Rolling the POS back below v50 makes upgraded PINs unreadable.
- clasp invalid_grant = owner renews env secret CLASPRC_JSON as admin@mwakete.com. Never secrets in chat. Any cost: ASK.
- Site browser suites: servers on 8099 and 8100, 4 at a time takes about 11 minutes; re-run a failure alone.
- Formatter rewrites whole JS files on Edit/Write: patch with a script.
- Other sessions push to the same repos: fetch first. Worktree /home/user/pos-pr24 = PR #24 branch.
- Bash hook: <=10 separators, <=500 chars, no inline Python; use scratchpad scripts. gh api REST only.

## open-questions
- See next-steps 3.
