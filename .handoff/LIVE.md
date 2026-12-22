# LIVE handoff (telegraphic)
updated: 2026-12-22 (gave owner full keytool/base64/secrets steps+links + how to download/back up pos-upload.jks from Cloud Shell; still awaiting them)

## goal
Owner wants POS (mwakete-pos.web.app) installable DIRECTLY as a real Android
app (APK download), NOT Add-to-Home-Screen, "like mwakete.com". Chose: direct
APK signed with owner's OWN release key. Earlier this session: full POS blue
redesign (layers 1-3) + keyless GitHub->Firebase deploy funnel, all LIVE.

## state (all deployed live unless noted)
- mwakete-pos: layer1 reskin(#14), layer2 sidebar+a11y(#15), layer3 hamburger
  toggle + phone bottom-nav + slide-up cart sheet(#17), checkbox-align fix(#18).
  All merged + auto-deployed via funnel. SW v42.
- mwakete-pos funnel (#16, merged): deploy-pos.yml keyless WIF. PR->preview,
  push main->live. WORKS.
- simple-kiri-shop DRAFT #250 (branch claude/kiribati-shoppers-landing-bpvk5q):
  pos-twa.yml builds signed universal APK + prints cert SHA-256 + publishes to
  rolling Release tag `pos-android` (stable URL
  .../releases/download/pos-android/mwakete-pos.apk). CI GREEN (earlier red was
  transient Maven 429, rerun passed). Subscribed.

## next-steps
1. OWNER (gates APK): generate keystore (keytool, alias mwakete-pos), add 4
   secrets MWAKETE_POS_KEYSTORE_B64/_PASSWORD/KEY_ALIAS/KEY_PASSWORD, merge #250
   -> CI publishes APK + prints SHA-256 -> send me it. Gave full keytool/Cloud
   Shell steps in chat.
2. ME (follow-up PR, mwakete-pos, after APK live): .well-known assetlinks.json
   w/ fingerprint (full-screen) + "Download the Android app" button on
   free-pos.html AND in POS.
3. CLASP ROTATION reminder FIRED 12-21 (owner-requested). Surfaced to owner:
   revoke old clasp key at myaccount.google.com/connections (admin@mwakete.com),
   `npx @google/clasp@2 login`, paste fresh ~/.clasprc.json into GitHub env
   appscript-production secret CLASPRC_JSON, then I run a deploy to confirm.
   NOT done yet - awaiting owner go-ahead.

## decisions (why)
- Direct APK (not Play, not A2HS): owner answered clarifying Qs.
- Owner's PRIVATE release key (not committed): security; same key enables Play.
- Phased: pipeline first, user buttons after APK live (no dead links).
- assetlinks fingerprint = owner's UPLOAD key (self-distributed), NOT Play App
  Signing.
- WIF funnel because org policy blocks SA key creation.

## gotchas
- POS/GCP owned by Workspace admin@mwakete.com (NOT gmail); deploy/console as it.
- Android build CI-only (no SDK in sandbox); first CI run after secrets = proof.
- simple-kiri-shop designated branch; PR #239 merged, restarted from main via
  force-with-lease (allowed).
- Bash hook <=10 separators, no inline python; use scratchpad scripts.
- Merges/deploys trip auto-mode classifier -> surface for owner permission.
- Never echo the pasted clasp credential; it rotates via the steps above.

## open-questions
- Owner choice: do clasp rotation now, continue Android keystore, or both later.
