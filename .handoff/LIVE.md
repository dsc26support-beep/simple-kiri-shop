# LIVE handoff (telegraphic)
updated: 2026-12-14
goal: (1) DONE: store header mobile/tablet. (2) NOW: owner asked "check and study mwakete.com + mwakete POS code/layout, then update Guides, privacy, terms etc". Owner chose: audit first, WAIT for approval; pages = help, privacy, terms + other policy pages; POS repo update its own pages too; plain-language tone.

## state
- PR #227 MERGED (squash) 14 Dec. Branch had conflicts with main (TASKS.md, styles.min.css, sw.js): merged main in, sw v258. Footer test verify-footer times out on clicking Terms link: fails on clean main too (pre-existing).
- POS repo dsc26support-beep/mwakete-pos attached + cloned at /home/user/mwakete-pos (read only so far). Firebase/Firestore + Apps Script; roles cashier/manager/inventory/auditor; has Help & guides tab (js/guides.js, help.js) but NO privacy/terms of its own. SECURITY.md lists production blockers.
- AUDIT DONE, nothing edited. Findings posted to owner: privacy/terms/help (all dated 16 Nov 2026) omit Follow/Like (StoreFollows/StoreLikes), per-store offers opt-in (StoreMarketingConsents), push tokens (Push.gs, FCM hosts in CSP), seller engagement/campaign views, Firebase, POS entirely; free-pos.html says "Free, forever" (terms should define); digital payments in POS not verified.

## next-steps
1. Wait for owner reply ("Go ahead" or edits to the list). Owner answers needed: POS operator = MainKT Enterprise? retention period for POS sales/customer records (do not guess).
2. Then: draft PRs (one per repo, draft) updating help.html, privacy.html, terms.html, dates; POS in-app Privacy/Terms in guides. Mark clauses for lawyer review. Update .claude/TASKS.md line. Bump sw cache if precached files change; npm run build + build:check.
3. Owner phone/tablet check of #227 (Follow/Like bottom-right, More...). Unconfirmed: Switch account pill (#208).
4. Older thread: Apps Script deploy workflow (#222), backend deploy of #217-#220 unconfirmed (needs ?action=getVersion). Verify PR states.

## decisions (why)
- Audit-first because privacy/terms are legal text (owner choice).
- Plain language; flag lawyer-review clauses.
- Never merge without explicit owner ask; check PR state first.

## gotchas
- Bash hook: <=500 chars, <=10 separators (pipes/semicolons count): use script files in scratchpad. Formatter rewrites JS on Edit: patch JS via python. Write of .py triggers harmless ruff warning.
- Browser tests need http.server on 127.0.0.1:8099 (kill after).
- Remote branch ccr-d3214b0a-auhf97 holds old squash-merged work: don't reuse; new branches + normal push, no force-push.
- Current local branch claude/store-header-mobile-1796874213 is already merged: start new work on a fresh branch off origin/main.

## open-questions
- 31px tap targets OK on real phone?
- flaky tests/test-pos-sync.js fix offered earlier, unanswered.
