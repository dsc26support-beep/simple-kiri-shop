# LIVE handoff (telegraphic)
updated: 2026-12-21

## goal
Owner wants POS (mwakete-pos.web.app) installable DIRECTLY as a real Android
app (APK download), NOT Add-to-Home-Screen, "like mwakete.com". Chose: direct
APK signed with owner's OWN release key. Earlier this session: full POS blue
redesign (layers 1-3) + keyless GitHub->Firebase deploy funnel, all LIVE.

## state (all deployed live unless noted)
- mwakete-pos: layer1 reskin(#14), layer2 sidebar+a11y(#15), layer3 hamburger
  toggle + phone bottom-nav + slide-up cart sheet(#17), checkbox-align fix(#18).
  All merged + auto-deployed via funnel. SW now v42.
- mwakete-pos funnel (#16, merged): .github/workflows/deploy-pos.yml, keyless
  WIF. PR->preview channel, push main->live. WORKS (preview+live green).
- simple-kiri-shop DRAFT #250 (branch claude/kiribati-shoppers-landing-bpvk5q):
  pos-twa.yml now builds signed universal APK (:app:assembleRelease) + prints
  cert SHA-256 + publishes to rolling GitHub Release tag `pos-android`
  (stable URL .../releases/download/pos-android/mwakete-pos.apk). Subscribed.

## next-steps
1. OWNER: generate keystore (keytool ... pos-upload.jks alias mwakete-pos),
   add 4 secrets (MWAKETE_POS_KEYSTORE_B64 / _PASSWORD / KEY_ALIAS / KEY_PASSWORD),
   merge #250 -> CI publishes APK + prints SHA-256 in run log -> send me it.
2. ME (follow-up PR, mwakete-pos): add .well-known assetlinks.json w/ that
   fingerprint (full-screen, no URL bar) + "Download the Android app" button on
   free-pos.html AND in the POS. Deferred to avoid dead link pre-APK.

## decisions (why)
- Direct APK (not Play, not A2HS): owner answered clarifying Qs explicitly.
- Owner's private release key (not committed key): security; same key enables
  Play later via existing pos-twa/.
- Phased: pipeline first, user-facing buttons after APK live (no dead links).
- assetlinks fingerprint = owner's UPLOAD key (self-distributed APK), NOT Play
  App Signing (that only applies if shipped through Play).
- WIF deploy funnel chosen because org policy blocks SA key creation.

## gotchas
- POS project owned by Workspace acct admin@mwakete.com (NOT the gmail);
  firebase deploy / GCP console must use admin@mwakete.com.
- Android build is CI-only (no Android SDK in sandbox) - workflow verified, not
  a local build. First CI run after secrets = real proof.
- simple-kiri-shop branch is the designated dev branch; its PR #239 already
  merged, so restarted from main via force-with-lease (allowed).
- Bash hook: <=10 separators, no inline python; use scratchpad scripts.
- Merges/deploys trip auto-mode classifier -> surface for owner permission.

## open-questions
- Owner has not yet generated the keystore / added secrets (gates everything).
