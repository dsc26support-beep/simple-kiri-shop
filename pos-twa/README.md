# Mwakete POS — Trusted Web Activity (Google Play)

A thin Android shell that wraps the live Mwakete POS app at
**https://mwakete-pos.web.app/** and publishes it to Google Play as
**`com.mwakete.pos`**. It contains no app logic of its own — the TWA opens the
PWA full-screen (no browser address bar) once the
[Digital Asset Links](https://developers.google.com/digital-asset-links) handshake
verifies. Versions mirror the SMS app (`android/`): AGP 8.5.2, Gradle 8.9, JDK 17,
SDK 34.

> The POS is a separate app on Firebase Hosting (the `mwakete-pos` repo), not
> part of this site. That is where its PWA, service worker and **assetlinks.json**
> live — see "the real assetlinks fingerprint" below.

## How it builds

GitHub Actions (`.github/workflows/pos-twa.yml`), not by hand:

- **Every change** → `:app:bundleDebug` runs as a compile check.
- **Signed release** (`:app:bundleRelease`) only builds once the owner adds the
  upload-key secrets (below). The `.aab` is attached to the run as an artifact.

Locally (optional, needs the Android SDK): `cd pos-twa && ./gradlew :app:bundleRelease`.

## Owner steps that are NOT done yet (these gate shipping)

This folder is the account-independent engineering. Four things still need the
owner, in order:

1. **D-U-N-S number** (free) for MainKT Enterprise, then open a **Play Console
   organisation account** ($25, already approved).
2. **Upload keystore** — generate one and add four repo secrets so CI can sign:
   `MWAKETE_POS_KEYSTORE_B64` (base64 of the `.jks`), `MWAKETE_POS_KEYSTORE_PASSWORD`,
   `MWAKETE_POS_KEY_ALIAS`, `MWAKETE_POS_KEY_PASSWORD`.
   Generate: `keytool -genkeypair -v -keystore pos-upload.jks -alias mwakete-pos -keyalg RSA -keysize 2048 -validity 10000`
   then `base64 -w0 pos-upload.jks` for the `_B64` secret. Keep the `.jks` safe and
   OFFLINE — never commit it.
3. **First upload + the real assetlinks fingerprint.** Create the app in Play
   Console, upload the release `.aab`, and turn **Play App Signing** ON (default).
   Then Play Console → **Test and release → App integrity → App signing** shows the
   **SHA-256 certificate fingerprint**. Paste that into the **`mwakete-pos`** repo's
   `.well-known/assetlinks.json` (served by Firebase at
   `https://mwakete-pos.web.app/.well-known/assetlinks.json`), then `firebase deploy`
   — that's what makes the shell open full-screen for real users.
   ⚠️ Use the **Play App Signing** fingerprint, not the upload key's — they differ.
   ⚠️ assetlinks now lives on Firebase (the POS origin), **not** on mwakete.com.
4. **Store listing + data-safety + screenshots** — copy in `docs/play-store-listing.md`.

## Why the browser bar until step 3

Until `assetlinks.json` carries the correct Play App Signing fingerprint, Android
can't verify the link, so the TWA falls back to a Custom Tab (a thin URL bar
shows). That's expected pre-launch; it disappears once step 3 lands.
