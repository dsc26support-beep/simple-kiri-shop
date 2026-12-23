# Handoff — POS Android direct-install (SHIPPED + LIVE)
date: 2026-12-22 23:36 UTC
repos: simple-kiri-shop (mwakete.com frontend) + mwakete-pos (POS PWA)
branch: claude/kiribati-shoppers-landing-bpvk5q (clean, pushed @ a1bf24d)

## goal
Make the POS (mwakete-pos.web.app) installable as a REAL Android app via signed
APK download (NOT Add-to-Home-Screen), full-screen, signed with owner's OWN
release key. COMPLETE this session.

## state — all LIVE, nothing pending verification
- APK: signed w/ owner release key, built+published by CI on every push to
  simple-kiri-shop main. Stable link:
  github.com/dsc26support-beep/simple-kiri-shop/releases/latest/download/mwakete-pos.apk
  (build android-25, ~413KB, verified via releases API).
- FULL-SCREEN install: mwakete-pos #19 MERGED -> "Deploy POS to Firebase"
  run GREEN -> /.well-known/assetlinks.json now live w/ signing fingerprint
  A5:78:AE:56:0C:39:6B:56:BF:63:C8:C7:0B:41:C3:99:D8:23:48:38:7C:EF:D2:41:07:7D:A9:EC:92:04:AF:2A
- DOWNLOAD BUTTONS: simple-kiri-shop #252 MERGED -> Pages deploy GREEN.
  free-pos.html both CTAs now lead "Download the Android app" + secondary
  "Open in your browser"; copy explains Android-install vs iPhone/desktop.
- Pipeline files: .github/workflows/pos-twa.yml (build+sign+publish),
  pos-twa/app/build.gradle.kts (release signing from 4 keystore secrets).
- Earlier LIVE: POS redesign #14/15/17/18, keyless Firebase WIF funnel #16,
  immutable-release publish fix #251. Both new PRs merged + unsubscribed.

## next-steps (none started)
1. CLASP KEY ROTATION (owner-requested earlier, NOT started): owner revokes old
   key at myaccount.google.com/connections (as admin@mwakete.com), runs
   `npx @google/clasp@2 login`, pastes fresh ~/.clasprc.json into GitHub env
   `appscript-production` secret CLASPRC_JSON; then Claude runs an apps-script
   deploy to confirm via ?action=getVersion. I offered to walk owner through;
   awaiting their yes/later.
2. (Optional, offered) add "Install the Android app" button INSIDE the POS
   (mwakete-pos index.html) for Android visitors, same stable link.

## decisions (why) — carried + new
- Direct APK + owner's private release key (keeps Play Store open later);
  self-distributed => assetlinks fingerprint = owner UPLOAD key, NOT Play App
  Signing.
- Immutable releases on repo => publish cuts a NEW release per build
  (tag android-<run>) w/ APK attached at creation + --latest; stable
  latest/download URL (can't mutate an existing immutable release's assets).
- Keyless Firebase funnel uses Workload Identity Federation b/c GCP org blocks
  service-account key creation.
- Phased delivery: APK pipeline first, confirmed live, THEN assetlinks+buttons
  (so no dead download links on the live marketing page).

## gotchas
- POS Firebase/GCP project owned by Workspace admin@mwakete.com (NOT the gmail
  dsc26.support@gmail.com). Firebase/GCP console actions use admin@mwakete.com.
- Android build is CI-only (no Android SDK in sandbox).
- mwakete-pos.web.app NOT reachable from sandbox proxy (403) => verify deploys
  via GH Actions run success + PR file content, not curl.
- GitHub: gh api REST only (GraphQL + gh porcelain blocked). CI w/
  contents:write does releases. PR ready/merge via gh api .../pulls/N/ccr/ +
  -X PUT .../merge -f merge_method=squash -f sha=<full40>.
- Merges trip the auto-mode classifier => need owner's explicit OK each time.
- designated branch; PRs squash-merge => next push restart from main + merge
  FETCH_HEAD (or force-with-lease, remote holds only already-merged history).
- Bash hook: <=10 statement seps, <=500 chars, no inline multi-stmt python.
- NEVER echo the pasted clasp credential or the keystore/base64/passwords.

## open-questions
- Owner: start clasp rotation now or later? (asked; awaiting)
