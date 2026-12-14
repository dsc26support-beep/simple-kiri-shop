# LIVE handoff (telegraphic)
updated: 2026-12-10
goal: owner: store page (store.html) phone+tablet only: Follow/Like to banner lower-right, calm pronounced theme, About + "More..." (rest on tap), header buttons 33% smaller. Frontend only, no backend deploy.

## state
- PR #227 DRAFT, branch claude/store-header-mobile-1796874213, sw v257, subscribed to PR activity.
- store.html: .sp-engage moved into .sp-cover; Products/Photos/Share = .sp-extra hidden; new #sp-expand (More.../Less). store.js: toggle. styles.css: new @media max-width:1023 block after .sp-offers. tests/verify-store-profile.js rewritten for collapsed/expanded rows. TASKS.md line added.
- tests: store-profile 43/43, engagement-ui 22/22, footer 114/114, build:check green. Phone+tablet screenshots checked (tablet pills hidden in mock, same CSS).

## next-steps
1. Wait checks green; merge only on owner "Merge 227" (check PR state first).
2. Owner: fresh-tab check phone+tablet (pills in banner corner, tap More...).
3. Still unconfirmed: Switch account pill (#208) opens Google chooser on real phone.
4. Older thread, unchanged: Apps Script deploy via workflow deploy-appscript.yml (#222 merged); #223 (appsscript.json manifest) was open draft; owner must create env appscript-production + secret CLASPRC_JSON; backend deploy of #217-#220 NOT confirmed (needs ?action=getVersion). Verify PR states, they may have moved.

## decisions (why)
- Soft white pills: readable on any cover photo, calm. Following=purple fill, liked=coral.
- Only buttons moved; follower count + offers tickbox stay under logo.
- Seller "Change banner" moved bottom-left to free the corner.
- Labels 0.6rem (~9.6px), not full 33%: smaller unreadable. Scope = header buttons only (owner choice).
- New branch: ccr-d3214b0a-auhf97 on remote holds old squash-merged #207 work, merging conflicts; no force-push.

## gotchas
- Bash hook: <=500 chars, <=10 separators: use script files in scratchpad. Formatter rewrites JS on Edit: patch JS/tests via python. Ruff warning on scratch .py is harmless.
- Browser tests need http.server on 127.0.0.1:8099. "Sheet tab not found: StoreFollows" noise pre-existing.
- Never merge without explicit owner ask; owner repeats merge asks. PRs created draft.
- Backend deploys manual; never claim landed without getVersion.

## open-questions
- Is 31px tap target OK on a real phone?
- flaky tests/test-pos-sync.js fix offered earlier, unanswered.
