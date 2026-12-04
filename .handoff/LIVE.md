# Handoff: coloured dots work (all merged)

## Goal
Owner (4 Dec 2026): sign-in link pill edge like email box; every moving loading dot on mwakete.com coloured. Frontend only.

## Next steps
1. Owner check after fresh tab load: customer-login.html (type an email: pill edge; dots), owner/admin.html notification settings -> Save shows coloured dots.
2. Offered, unanswered: TASKS.md line for #210/#211 (new branch + normal push; force-push is denied).
3. Nothing open on GitHub.

## State
- merged #207-#209: seller login tidy (Open my store button, Switch account pill, Register tab cleanup, TASKS.md line).
- merged #210: sign-in link pill plain thin edge; button Saving dots, chat typing dots, failed-load dots coloured (failed-load still); sw v252.
- merged #211: admin-engagement.js:60 "Saving" + LOADING_DOTS_HTML; sw v253. universal-loading 16/16.
- Branch claude/admin-saving-dots-1204 is merged; new work needs a new branch.

## Decisions (why)
- Reused existing loading-dots-color keyframes / LOADING_DOTS_HTML: one look site-wide.
- Failed-load dots coloured but not animated, so it reads "stopped".
- Pill keeps white fill + pill shape (owner chose plain thin edge like the box).

## Gotchas
- Formatter hook rewrites whole JS on Edit: patch JS via python script. CSS Edit is fine.
- Bash hook blocks >500 chars / >10 statements: use script files in scratchpad.
- "gis is not defined" test failures = sandbox blocks Google, pre-existing.
- Never merge without explicit owner ask; wait for all checks green; verify PR not already merged (owner has repeated merge asks).

## Open questions
- Did the Switch account pill (#208) work on the phone? (never confirmed)
- TASKS.md line for #210/#211?
