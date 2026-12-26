# LIVE handoff — Firebase sign-in deploy confirmed

**Updated:** 2026-12-26 · branch `claude/tasks-fbsignin-deploy-note-1798160859`

## Goal
Get the merged "Sign in with Mwakete" Firebase bridge (#239 + #243)
deployed to the live Apps Script backend, and track it in TASKS.md.

## State (now)
- Backend DEPLOYED + owner-confirmed 25 Dec: `?action=getVersion=fbsignin1-2026-12-16`.
  Version gap brandsync1-2026-12-15 → fbsignin1-2026-12-16 CLOSED. main == live.
- Owner ran the deploy locally (clasp push + clasp deploy -i on their own machine,
  admin@mwakete.com). Sandbox CANNOT deploy (see gotchas).
- `.claude/TASKS.md` line 48 updated NEEDS DEPLOY → DEPLOYED + owner-confirmed.
- Draft PR #258 (docs-only, .claude/TASKS.md) — commits e6cc8b8 + 5b7d420 pushed.
  gitleaks green; other CI path-filtered (expected). User wants it LEFT AS DRAFT.

## Next steps
- AWAITING owner: run `firebaseVerify` smoke test LOCALLY (sandbox cannot — see
  gotchas) and paste JSON back. Command given in chat with the real /exec URL
  (config.js APPS_SCRIPT_URL, AKfycby70...exec); mint token via POS browser
  console `await firebase.auth().currentUser.getIdToken()`. Expect
  {ok:true,uid,email,emailVerified,name}. Add -L if empty (302 to googleusercontent).
- firebaseSignIn is live-but-dormant until POS frontend calls it.
- PR #258 marked READY FOR REVIEW (draft:false, via CCR ready_for_review route);
  merge is owner's call. gitleaks re-runs on new head.

## Decisions (why)
- Deploy is owner-only: done on their machine, not here.
- TASKS.md note kept on the SAME draft PR so the record tracks reality in one place.
- Unsubscribed from PR #258 webhooks (CI green, parked) to stop background pings.

## Gotchas
- This cloud sandbox CANNOT deploy Apps Script: clasp not installed, and
  script.google.com is proxy-blocked (403, confirmed 24 Dec). clasp login needs
  a browser OAuth as admin@mwakete.com — always a human step.
- Backend account is admin@mwakete.com (NOT dsc26.support) — all clasp/Google steps.
- FIREBASE_API_KEY is a PUBLIC client value, not a secret.
- Pre-flight Script Properties (owner-set 15 Dec): FIREBASE_PROJECT_ID=mwakete-pos,
  FIREBASE_API_KEY=<POS web API key>. Endpoint fails closed if missing.
- No new tabs/triggers/OAuth scopes for this change.
- GitHub GraphQL blocked → use REST / CCR routes for PR ops.

## Open questions
- Awaiting owner's firebaseVerify JSON output to interpret + confirm token path.
