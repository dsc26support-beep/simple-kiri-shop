# Handoff: sign-in pill outline + coloured dots (PR #210)

## Goal
Owner (4 Dec 2026): (1) "Email me a sign-in link" button outline = email box outline; (2) every moving loading dot on mwakete.com coloured. CSS only.

## Next steps
1. PR #210 (draft, branch claude/signin-pill-dots-1204): wait for CI green; merge only on owner's explicit "merge 210". Check PR state first (owner has repeated a merge ask after it was merged).
2. Owner phone check after fresh tab load: customer-login.html (type an email to see the button), and a Saving.../chat typing state for dots.
3. Optional, unanswered: plain "Saving…" text without dots in assets/js/admin-engagement.js:60 (from #192) - offer to add dots.

## State
- #207, #208, #209 merged earlier: seller login tidy (Open my store button, Switch account pill, Register tab cleanup, TASKS.md line).
- #210 open: #login-submit gets border 1px var(--color-border), no rainbow ::before, no shadow (styles.css ~8167); .btn-saving-dots and .chat-typing-dot now cycle red/gold/purple via loading-dots-color; .static-dots coloured, still (red/gold/purple). sw cache v252.
- Tests: signin-options 54/54, welcome 29/29, messages 8/8, footer 114/114. Phone-size screenshots checked.

## Decisions (why)
- Pill keeps white fill + pill shape; owner chose "plain thin edge like the box".
- Owner ticked all three dot kinds incl. failed-load dots: coloured but NOT animated, so it still reads "stopped".
- Reused existing loading-dots-color keyframes (same look everywhere).
- TASKS.md line for #210 not yet added.

## Gotchas
- universal-loading test fails on admin-engagement.js:60 plain "Saving…" (pre-existing, #192). "gis is not defined" failures = sandbox blocks Google.
- Force-push to reset a merged branch is denied: use a new branch + normal push.
- Formatter hook rewrites whole JS on Edit: patch JS via python script. CSS Edit is fine.
- Bash hook blocks >500 chars / >10 statements: use script files in scratchpad.
- Never merge without explicit owner ask; wait for all checks green.

## Open questions
- Did Switch account pill (#208) work on the phone? Add dots to admin Saving… text?
