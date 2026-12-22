# Handoff — Mwakete POS Android APK + redesign (snapshot)
project: kiribatimarket / mwakete-pos
saved: 2026-12-22 22:12 UTC

## goal
Make the POS (mwakete-pos.web.app) installable DIRECTLY as a real Android app
(downloadable APK), NOT Add-to-Home-Screen, "like mwakete.com". Owner chose: a
direct APK signed with the owner's OWN private release key. (Earlier this
session: full POS blue redesign layers 1-3 + keyless GitHub->Firebase deploy
funnel — all merged and LIVE.)

## state (live unless noted)
- mwakete-pos LIVE: reskin #14, sidebar+a11y #15, hamburger+phone bottom-nav+
  cart sheet #17, checkbox-align fix #18. SW v42. Deploy funnel #16 merged:
  deploy-pos.yml keyless WIF (PR->preview, push main->live) WORKS.
- simple-kiri-shop DRAFT #250 (branch claude/kiribati-shoppers-landing-bpvk5q):
  .github/workflows/pos-twa.yml now builds a signed universal APK
  (:app:assembleRelease), prints the signing cert SHA-256, and publishes the
  APK to a rolling GitHub Release tag `pos-android` — stable URL
  https://github.com/dsc26support-beep/simple-kiri-shop/releases/download/pos-android/mwakete-pos.apk
  Release step gated on push-to-main + keystore secrets present. CI GREEN
  (earlier red was a transient Maven Central 429; rerun passed). PR watched.

## next-steps (none started)
1. OWNER (gates everything): generate keystore `keytool -genkeypair -v
   -keystore pos-upload.jks -alias mwakete-pos -keyalg RSA -keysize 2048
   -validity 10000`; add 4 repo secrets MWAKETE_POS_KEYSTORE_B64 (base64 -w0),
   _PASSWORD, KEY_ALIAS(=mwakete-pos), KEY_PASSWORD; merge #250 -> CI publishes
   APK + prints SHA-256 -> owner sends fingerprint. Full steps given in chat
   (Cloud Shell recommended). NOT done yet.
2. ME after APK live (follow-up PR, mwakete-pos): add .well-known/assetlinks.json
   with that fingerprint (opens full-screen, no URL bar) + "Download the Android
   app" button on free-pos.html AND inside the POS. Deferred so no dead link
   pre-APK. free-pos.html = mwakete.com's existing POS-install page.
3. CLASP KEY ROTATION (owner-requested reminder, fired 12-21, NOT done): owner
   revokes old clasp key at myaccount.google.com/connections (admin@mwakete.com),
   `npx @google/clasp@2 login`, paste fresh ~/.clasprc.json into GitHub env
   appscript-production secret CLASPRC_JSON; then I run a deploy to confirm.

## decisions (why) — carried forward
- Direct APK (not Play Store, not A2HS): owner answered clarifying Qs explicitly.
- Owner's PRIVATE release key, not a committed key: security; same key also
  enables Play later via existing pos-twa/.
- Phased delivery: build pipeline first, user-facing buttons + assetlinks after
  the APK is actually live (avoids a dead download link on the live site).
- assetlinks fingerprint = owner's UPLOAD key (self-distributed APK), NOT Play
  App Signing (that only applies if shipped through Play).
- Deploy funnel uses Workload Identity Federation because the GCP org policy
  blocks service-account key creation.

## gotchas
- POS Firebase/GCP project owned by Workspace acct admin@mwakete.com (NOT the
  gmail dsc26.support@gmail.com); firebase deploy / GCP console must use it.
- Android build is CI-only (no Android SDK in sandbox) — workflow verified by
  reading, not a local build; first CI run after secrets = real proof.
- simple-kiri-shop designated dev branch = claude/kiribati-shoppers-landing-bpvk5q;
  its PR #239 already merged, so I restarted it from main via force-with-lease.
- Bash hook: <=10 statement separators, no inline python; use scratchpad scripts.
- Merges/deploys trip the auto-mode classifier -> surface for owner permission.
- NEVER echo the clasp credential the owner pasted on 12-16; rotate via step 3.

## open-questions
- Owner picking order: Android keystore now vs clasp rotation vs both later.
  (Owner just said "continue with the Android keystore".)
