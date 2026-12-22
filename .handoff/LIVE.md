# LIVE handoff (telegraphic)
updated: 2026-12-22 (APK signed+built OK; publish fix #251 awaiting owner merge approval)

## goal
POS (mwakete-pos.web.app) installable DIRECTLY as a real Android app (APK
download), NOT Add-to-Home-Screen. Direct APK signed with owner's OWN release
key. (Earlier: full POS redesign layers 1-3 + keyless Firebase funnel, LIVE.)

## state
- APK PIPELINE: #250 MERGED. Owner added the 4 keystore secrets. First main
  run (51193670631) BUILT + SIGNED the APK fine and PRINTED the fingerprint;
  only the "Publish to Release" step FAILED: repo has IMMUTABLE RELEASES, so
  rolling-tag re-upload -> HTTP 422.
- SIGNING FINGERPRINT (SHA256, for assetlinks):
  A5:78:AE:56:0C:39:6B:56:BF:63:C8:C7:0B:41:C3:99:D8:23:48:38:7C:EF:D2:41:07:7D:A9:EC:92:04:AF:2A
- FIX PR #251 (branch claude/kiribati-shoppers-landing-bpvk5q): publish step now
  cuts a NEW release per build (tag android-<run>) w/ APK attached + --latest;
  stable URL .../releases/latest/download/mwakete-pos.apk. MERGE BLOCKED by
  auto-mode classifier -> surfaced to owner for approval (NOT merged yet).
- Stray empty `pos-android` release exists (publish half-ran); can't delete from
  here (CI only); harmless, won't be --latest.
- Earlier LIVE: redesign #14/#15/#17/#18, funnel #16. SW v42.

## next-steps
1. OWNER: approve the #251 merge prompt -> CI republishes APK to latest/download.
2. ME: verify APK at latest/download URL works; then follow-up PR (mwakete-pos):
   .well-known/assetlinks.json with the fingerprint above (full-screen) + add
   "Download the Android app" button on free-pos.html AND in the POS, pointing
   to the latest/download URL.
3. CLASP ROTATION reminder still pending owner (revoke old key, clasp login,
   update CLASPRC_JSON secret) - not started.

## decisions (why)
- Immutable releases -> per-build release + --latest + latest/download URL
  (can't update assets on an existing immutable release).
- Direct APK, owner's private key (enables Play later). Phased: pipeline then
  buttons. assetlinks fingerprint = owner upload key (self-distributed).
- WIF funnel because org blocks SA key creation.

## gotchas
- POS/GCP owned by Workspace admin@mwakete.com (NOT gmail).
- Android build CI-only (no SDK in sandbox).
- designated branch; prior PRs squash-merged, restart from main + force-w-lease.
- gh release create/delete + GraphQL blocked from session; CI (contents:write)
  does releases. Bash hook <=10 seps, <=500 chars, no inline python.
- Merges trip auto-mode classifier -> surface for owner approval.
- Never echo the pasted clasp credential.

## open-questions
- Owner to approve #251 merge; then clasp rotation whenever.
