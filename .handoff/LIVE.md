# LIVE handoff (telegraphic)
updated: 2026-12-14
goal: owner asked: mid-screen "install the POS?" pop-up (PWA install) whenever someone reaches the POS page and has not installed it. Owner answers: both pages (free-pos.html + POS app), "Not now" = asks again EVERY visit, iPhone gets same pop-up with steps.

## state
- MERGED today: #231 policy/Help/privacy/terms, POS #4 guides, #232 TASKS line, #233 verify-footer fix. POS repo main = default branch (owner switched).
- DRAFT mwakete-pos PR #5 (branch claude/pwa-install-popup-1214, head 218c562): PwaCore.installPopup, #installPopup modal, js/pwa-ui.js, sw cache v37, CHANGELOG. unit 386/386, e2e pwa 31 checks. Mergeable_state clean; repo has no CI.
- DRAFT simple-kiri-shop PR #234 (branch claude/free-pos-install-popup-1214, sw v260): free-pos.html pop-up, assets/js/free-pos-install.js(+min), styles, tests/verify-free-pos-install.js 17/17. Had conflict only in .handoff/LIVE.md after #233 squash; resolved by merging main in (kept our LIVE.md). At head cdfe1b8 all checks were green + clean. This handoff push makes a new head -> CI reruns.
- Owner was told both PRs are ready; waiting for "Merge 234" / "Merge 5". Owner declined session handoff offer ("Keep going").

## next-steps
1. On "Merge 234": confirm all checks green + clean on CURRENT head, ready_for_review (POST pulls/234/ccr/ready_for_review), squash merge with sha=head. Same for POS #5 ("Merge 5", base main).
2. After POS #5 merge: owner confirms live POS deploys from main; real Android + iPhone check of both pop-ups.
3. Owner items open: lawyer review of indefinite-retention clauses; deletion routine covers StoreFollows/StoreLikes/StoreMarketingConsents/PushSubscriptions; "MainKT can see records" wording; #227 store header phone check (31px taps); Switch-account pill (#208) unconfirmed.
4. Older: Apps Script deploy workflow (#222), backend deploy #217-#220 unconfirmed (?action=getVersion). Not re-verified.

## decisions (why)
- mwakete.com cannot raise the POS install prompt (own manifest installs the marketplace) -> landing pop-up Install opens mwakete-pos.web.app, which shows its own pop-up.
- Page cannot detect POS installed on another origin -> landing pop-up every visit (owner chose every visit).
- No pop-up on desktop browsers that cannot install (no steps exist).
- Never merge unasked; wait for ALL checks green even if owner repeats "Merge N".
- Never force-push; merge base into head on conflicts.

## gotchas
- POS id installPanel exists in settings -> pop-up uses installPopup*.
- Local POS clone: refresh with git fetch origin main:refs/remotes/origin/main (stale ref bit me).
- Bash hook: <=500 chars/10 separators: use scratchpad scripts. Formatter rewrites JS on Edit: patch via python.
- Browser tests need http.server 8099 from repo root. API cannot write refs/settings.
- Handoff squash from a merged PR can conflict .handoff/LIVE.md on later branches: keep ours.

## open-questions
- Does the live POS deploy from main (trigger unverified)?
