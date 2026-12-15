# LIVE handoff (telegraphic)
updated: 2026-12-15
goal: owner asked: mid-screen "install the POS?" pop-up (PWA install) when someone reaches the POS page and has not installed it. DONE, merged, TASKS.md updated. Nothing open on my side.

## state
- MERGED: #231 policy/Help/privacy/terms, POS #4 guides, #232, #233 verify-footer fix, #234 (free-pos.html install pop-up, sw v260), mwakete-pos #5 (POS install pop-up, sw cache v37), #238 (TASKS.md: install pop-up merged). POS repo main = default branch.
- Owner CONFIRMED 15 Dec: the POS deploys from main -> POS #5 ships on its next deploy. Saved as memory note project-pos-deploys-from-main (save was "not yet saved"/being checked).
- No open PRs from this session. Branch claude/tasks-install-popup-merged-1215 is merged (handoff commits push to it, no PR).
- Owner answers that shaped the pop-up: both pages; "Not now" = asks again EVERY visit; iPhone gets same pop-up with steps.

## next-steps
1. Owner: test both pop-ups on a real Android phone + iPhone and report (only desktop-browser tested). POS may need one hard refresh (cache v37).
2. Owner items open: lawyer review of indefinite-retention clauses; deletion routine covers StoreFollows/StoreLikes/StoreMarketingConsents/PushSubscriptions; "MainKT can see records" wording + email-help offer for POS customer removal; #227 store header phone/tablet check (31px taps); Switch-account pill (#208) unconfirmed on real phone.
3. Older: Apps Script deploy workflow (#222), backend deploy #217-#220 unconfirmed (?action=getVersion). Not re-verified.
4. Do nothing new without owner asking. Never merge unasked.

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
- None blocking. Live deploy not verifiable from sandbox (no network path to the live site).
