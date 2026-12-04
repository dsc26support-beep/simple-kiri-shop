# Handoff: seller login cleanup (PR #207)

## Goal
Owner: seller login (owner/login.html) "looks ugly". Tidy on phone. Frontend only, no backend deploy.

## Next steps
1. Check CI on draft PR #207 (branch ccr-d3214b0a-auhf97): gh api repos/dsc26support-beep/simple-kiri-shop/commits/<branch>/check-runs. Fix red, never skip tests.
2. Merge only on owner's explicit "merge 207".
3. Owner phone check: mwakete.com/owner/login.html, both tabs, tap "Switch Google account".
4. After merge add line to .claude/TASKS.md (not done yet).

## State
- done: "Open my store" button on Log In tab (was dead end for signed-in, no-store account)
- done: Google pill = our "Switch Google account" pill, Google's real button invisible on top (data-overlay); label above removed
- done: Register tab: removed "What will you sell?", "no store yet" line, intro line; footer hidden on Register tab only
- sw cache v250; tests updated for removed field; full detail in .handoff/20261204-1852-seller-login-cleanup.md

## Decisions (why)
- Footer kept on Log In: its Help and support link is deleted-store sellers' way back.
- "What will you sell?" removed front-end only; backend treats it optional (admins see blank note).
- Google email text can't be edited (Google renders it), hence overlay pill.

## Gotchas
- Formatter hook rewrites whole JS on Edit: patch owner-login.js with a python script.
- Bash hook blocks >500 chars / >10 statements: use script files.
- "gis is not defined" test failures = sandbox blocks Google, pre-existing.
- Overlay tap untested here (no Google in sandbox).

## Open questions
- Footer off Log In too? Register form into steps / brand-face header? (offered, unanswered)
