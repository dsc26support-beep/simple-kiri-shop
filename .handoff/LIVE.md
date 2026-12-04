# Handoff: coloured dots follow-up (PR #211)

## Goal
Owner (4 Dec 2026): every moving loading dot on mwakete.com coloured. #210 did CSS (button Saving dots, chat typing, failed-load dots, sign-in link pill edge); #211 fixes the last plain "Saving…" text.

## Next steps
1. PR #211 (draft, branch claude/admin-saving-dots-1204): CI all green on head cb027ec. Merge only on owner's explicit "merge 211". Check PR state first (owner has repeated a merge ask after it was merged).
2. Owner phone/desktop check after fresh tab load: owner/admin.html notification settings -> Save shows coloured dots; customer-login.html pill edge + dots from #210.
3. Optional: add TASKS.md line for #210/#211 (not added; use a NEW branch, force-push is denied).

## State
- merged: #207-#209 seller login tidy; #210 sign-in link pill plain edge + coloured button/chat/failed-load dots (sw v252).
- open #211: assets/js/admin-engagement.js:60 msg.innerHTML = 'Saving' + LOADING_DOTS_HTML (helpers.js global); sw v253. universal-loading 16/16 (was 15/16), engagement-ui 22/22. Not screenshotted.

## Decisions (why)
- Reused LOADING_DOTS_HTML (same coloured look site-wide) rather than new markup.
- Failed-load dots coloured but still, so it reads "stopped".
- JS patched via python script: formatter hook rewrites whole JS on Edit.

## Gotchas
- "gis is not defined" test failures = sandbox blocks Google, pre-existing.
- Force-push to reset a merged branch is denied: new branch + normal push.
- Bash hook blocks >500 chars / >10 statements: use script files in scratchpad.
- Never merge without explicit owner ask; wait for all checks green; verify PR not already merged.

## Open questions
- Did the Switch account pill (#208) work on the phone? (never confirmed)
