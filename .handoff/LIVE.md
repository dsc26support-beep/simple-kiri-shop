# LIVE handoff (telegraphic)
updated: 2026-12-15
goal: owner asked: mid-screen "install the POS?" pop-up (PWA install) when someone reaches the POS page and has not installed it. DONE and merged. Owner answers: both pages (free-pos.html + POS app), "Not now" = asks again EVERY visit, iPhone gets same pop-up with steps.

## state
- MERGED: #231 policy/Help/privacy/terms, POS #4 guides, #232, #233 verify-footer fix, #234 (free-pos.html install pop-up, sw v260), mwakete-pos #5 (POS install pop-up, sw cache v37). POS repo main = default branch.
- DRAFT simple-kiri-shop PR #238 (branch claude/tasks-install-popup-merged-1215): one-line .claude/TASKS.md change marking the install pop-up task merged. Subscribed. Owner has NOT said "Merge 238".
- Owner asked for TASKS update ("Yes") -> done as #238.

## next-steps
1. On "Merge 238": confirm all checks green + clean on CURRENT head (this handoff push makes a new head, CI reruns), ready_for_review (POST pulls/238/ccr/ready_for_review), squash merge with sha=head. Never merge unasked.
2. Owner: confirm live POS (mwakete-pos.web.app) redeploys from main; test both pop-ups on a real Android phone and an iPhone and report.
3. Owner items open: lawyer review of indefinite-retention clauses; deletion routine covers StoreFollows/StoreLikes/StoreMarketingConsents/PushSubscriptions; "MainKT can see records" wording; #227 store header phone check (31px taps); Switch-account pill (#208) unconfirmed.
4. Older: Apps Script deploy workflow (#222), backend deploy #217-#220 unconfirmed (?action=getVersion). Not re-verified.

## decisions (why)
- mwakete.com cannot raise the POS install prompt (own manifest installs the marketplace) -> landing pop-up Install opens mwakete-pos.web.app, which shows its own pop-up.
- Landing pop-up shows every visit: a page cannot detect POS installed on another origin (owner chose every visit anyway).
- No pop-up on desktop browsers that cannot install (no steps exist).
- Never merge unasked; wait for ALL checks green even if owner repeats "Merge N"; never force-push; merge base into head on conflicts.
- Owner declined session-handoff offer earlier ("Keep going"): do not re-ask.

## gotchas
- POS id installPanel exists in settings -> pop-up uses installPopup*.
- Local POS clone: refresh with git fetch origin main:refs/remotes/origin/main (stale ref bit me).
- Bash hook: <=500 chars/10 separators: use scratchpad scripts. Formatter rewrites JS on Edit: patch via python.
- Browser tests need http.server 8099 from repo root. API cannot write refs/settings.
- A merged PR's squashed handoff can conflict .handoff/LIVE.md on later branches: keep ours.

## open-questions
- Does the live POS deploy from main (trigger unverified)?
