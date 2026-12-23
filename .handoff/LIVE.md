# LIVE handoff (telegraphic)
updated: 2026-12-23 (APK live; clasp rotated; +system-map guide artifact)

## goal
POS (mwakete-pos.web.app) installable DIRECTLY as a real Android app (signed
APK download), NOT Add-to-Home-Screen. Full-screen (no address bar). DONE.

## state (all LIVE)
- APK: signed w/ owner's release key, built+published by CI every push to main.
  Stable link: github.com/dsc26support-beep/simple-kiri-shop/releases/latest/
  download/mwakete-pos.apk (build android-25, ~413KB, verified).
- FULL-SCREEN: mwakete-pos #19 MERGED -> funnel deploy run GREEN ->
  /.well-known/assetlinks.json live w/ signing fingerprint
  A5:78:AE:56:0C:39:6B:56:BF:63:C8:C7:0B:41:C3:99:D8:23:48:38:7C:EF:D2:41:07:7D:A9:EC:92:04:AF:2A
- BUTTONS: simple-kiri-shop #252 MERGED -> Pages deploy GREEN. free-pos.html
  both CTAs lead "Download the Android app" + "Open in your browser" fallback.
- Earlier LIVE: redesign #14/15/17/18, keyless Firebase funnel #16, publish-fix
  #251. Both PRs unsubscribed (merged).

## next-steps
1. CLASP ROTATION: DONE. Owner revoked old key (myaccount connections,
   admin@mwakete.com), ran clasp login, updated GitHub env appscript-production
   secret CLASPRC_JSON. ME: ran Deploy Apps Script workflow in CHECK mode
   (run 51205095411) -> GREEN: new cred authenticates + repo==live, nothing
   changed. Old Dec-16 pasted cred now dead. Offered optional full `deploy` run
   to re-confirm ?action=getVersion end-to-end; owner not yet answered (not
   needed - no pending apps-script change).
2. (Optional, offered earlier) "Install the Android app" button INSIDE the POS
   (mwakete-pos index.html) for Android users.
3. SYSTEM-MAP GUIDE: built an artifact explaining how mwakete.com <-> POS <->
   customers <-> vendors connect (live vs planned), at
   claude.ai/artifact/BbimMSAdJha3NJ5ztkX2QW (private to owner). Offered to also
   add docs/system-map.md in repo; owner not yet answered. Grounded in
   docs/architecture.md + docs/pos-integration-architecture.md +
   docs/mwakete-pos-architecture.md + docs/pos-marketplace-funnel.md.

## decisions (why)
- Direct APK + owner's private key (enables Play later); self-distributed ->
  assetlinks fingerprint = owner UPLOAD key, not Play App Signing.
- Immutable releases -> per-build release android-<run> + --latest + stable
  latest/download URL (can't mutate an existing immutable release's assets).
- WIF funnel because GCP org blocks SA key creation.
- Phased: pipeline -> assetlinks+buttons (APK confirmed live first, no dead links).

## gotchas
- POS/GCP owned by Workspace admin@mwakete.com (NOT the gmail).
- Android build CI-only (no SDK in sandbox).
- mwakete-pos.web.app NOT reachable from sandbox proxy (403) -> verify via deploy
  run success + PR file content, not curl.
- designated branch; PRs squash-merge -> restart from main + merge FETCH_HEAD (or
  force-w-lease) on next push.
- gh api REST only (GraphQL + gh porcelain blocked). CI (contents:write) does
  releases. Bash hook: <=10 seps, <=500 chars, no inline python (single -c ok).
- Merges need owner's explicit OK (auto-mode classifier). Never echo clasp cred.

## decisions (clasp rotation, why)
- Dec-16 clasp cred pasted in chat => treat as exposed, rotate. Revoke FIRST
  then clasp login: clasp shares one OAuth app, so myaccount revoke kills ALL
  its tokens at once; revoking before the fresh login leaves the new token safe.
- CHECK mode (not deploy) is enough to prove the rotated key works (it signs in
  + pulls); deploy only needed if republishing code.

## open-questions
- Owner: run optional full `deploy` to re-confirm getVersion end-to-end? (asked;
  awaiting; not required).
