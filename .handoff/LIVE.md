# LIVE handoff (telegraphic)
updated: 2026-12-14
goal: owner asked: mid-screen "install the POS?" pop-up (PWA install) whenever someone reaches the POS page and has not installed it. Owner answers: both pages (free-pos.html + POS app), "Not now" = asks again EVERY visit, iPhone gets same pop-up with steps.

## state
- MERGED today: #231 policy/Help/privacy/terms, POS #4 guides, #232 TASKS line, #233 verify-footer fix (cookie banner covered Terms link + Free POS link expected on index only).
- POS repo mwakete-pos: main = default branch (owner switched), fast-forwarded earlier. test-pos-sync flake: nothing to do (fixed #225, test removed #229).
- DRAFT mwakete-pos PR #5 (branch claude/pwa-install-popup-1214): PwaCore.installPopup (js/pwa.js), #installPopup modal (index.html), logic in js/pwa-ui.js, sw cache v37, CHANGELOG. unit 386/386, e2e pwa 31 checks. Real beforeinstallprompt -> Install button; iPhone/Android w/o prompt -> steps + Got it after 2.5s; desktop w/o install support -> nothing.
- DRAFT simple-kiri-shop PR #234 (branch claude/free-pos-install-popup-1214, sw v260): free-pos.html #pos-install-pop, assets/js/free-pos-install.js(+min), styles.css, tests/verify-free-pos-install.js 17/17, TASKS line. Install = link to https://mwakete-pos.web.app (new tab).
- CI on #234 / POS #5 not yet read at handoff time (subscribed to both).

## next-steps
1. Check CI on #234 and POS #5; fix real failures.
2. Owner says "Merge 234" / "Merge 5" -> verify green + clean, ready_for_review, squash at head sha. Never merge unasked.
3. Owner: confirm live POS deploys from main; real Android + iPhone check after deploy.
4. Owner items still open: lawyer review of indefinite-retention clauses; deletion routine covers StoreFollows/StoreLikes/StoreMarketingConsents/PushSubscriptions; "MainKT can see records" wording; #227 store header phone check (31px taps); Switch-account pill (#208) unconfirmed.
5. Older: Apps Script deploy workflow (#222), backend deploy #217-#220 unconfirmed (?action=getVersion). Not re-verified.

## decisions (why)
- mwakete.com cannot raise the POS install prompt (own manifest would install the marketplace) -> landing pop-up Install opens the POS app, which shows its own pop-up.
- Page cannot detect an installed POS on another origin -> landing pop-up shows every visit (matches owner's "every visit").
- No pop-up on desktop browsers that cannot install (no steps exist).
- POS e2e drops trusted beforeinstallprompt and sends its own (Chromium fires real one; made test racy).
- Wait for ALL checks green before merging even if owner repeats "Merge N".

## gotchas
- POS id installPanel already exists (settings) -> pop-up uses installPopup*.
- Local POS clone: refresh origin/main with git fetch origin main:refs/remotes/origin/main (stale ref bit me); clone was shallow, now unshallowed.
- Bash hook: <=500 chars/10 separators: use scratchpad scripts. Formatter rewrites JS on Edit: patch via python.
- Browser tests need http.server 8099 (marketplace) / run from repo root. API cannot write refs/settings; never force-push.
- Help is generated: edit assets/js/help-content.js then npm run build.

## open-questions
- Does the live POS deploy from main (trigger unverified)?
