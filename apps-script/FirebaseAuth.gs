/**
 * Firebase ID-token verification for the Mwakete POS <-> marketplace account
 * bridge. PHASE 0 (prototype): this file only PROVES a Firebase ID token minted
 * by the POS (Firebase project `mwakete-pos`) can be verified here and turned
 * into a trusted {uid, email, emailVerified, name}. It issues no session and
 * writes no account. Phase 1 replaces actionFirebaseVerify with a real
 * firebaseSignIn that feeds resolveProviderSignIn in CustomerIdentities.gs, the
 * same way actionGoogleSignIn does. See docs/pos-marketplace-funnel.md.
 *
 * HOW THE TOKEN IS CHECKED  (mirrors verifyGoogleIdToken in CustomerOAuth.gs)
 * --------------------------------------------------------------------------
 * A Firebase ID token is a JWT signed by Google for one Firebase project.
 * Apps Script has no RSA/JWT verification built in, so rather than hand-roll
 * signature checking we hand the token to Google's own Identity Toolkit
 * `accounts:lookup`, which validates the signature + project binding and
 * returns the current account record. One extra network call per sign-in.
 *
 * Every check below is load-bearing; dropping any makes the endpoint forgeable:
 *   aud === FIREBASE_PROJECT_ID          a token for ANY other Firebase project
 *                                        must never be accepted here.
 *   iss === securetoken.google.com/<pid> same, from the issuer side.
 *   exp is in the future.
 *   accounts:lookup returns the user     authoritative signature + project check
 *                                        (a foreign-project token fails here).
 *   localId === token `sub`              the looked-up account is the token's.
 *   emailVerified === true               an unverified address must never match
 *                                        an existing Mwakete account (that is
 *                                        what would hand over someone's history).
 *
 * Config lives in Script Properties and the endpoint FAILS CLOSED without it:
 *   FIREBASE_PROJECT_ID = mwakete-pos
 *   FIREBASE_API_KEY     = an API key FOR SERVERS (Identity Toolkit API only, no
 *                          website restriction). Not the POS web key: that one
 *                          works only from the POS web address, so Google
 *                          refuses it here. See docs/pos-marketplace-funnel.md.
 */

// Anti brute-force on a stolen-token replay; mirrors the Google limiter.
var FIREBASE_SIGNIN_MAX = 10;
var FIREBASE_SIGNIN_WINDOW_SECONDS = 900;

var FIREBASE_LOOKUP_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=';
var FIREBASE_ISSUER_PREFIX = 'https://securetoken.google.com/';

/**
 * Decodes a JWT's payload (middle segment) WITHOUT verifying the signature.
 * The signature is checked authoritatively by accounts:lookup; this only lets
 * us pin the project (aud/iss) and fail fast on an expired token.
 */
function decodeFirebaseJwtPayload_(idToken) {
  var parts = String(idToken || '').split('.');
  if (parts.length !== 3) return null;
  try {
    var bytes = Utilities.base64DecodeWebSafe(parts[1]);
    return JSON.parse(Utilities.newBlob(bytes).getDataAsString());
  } catch (e) {
    return null;
  }
}

/**
 * Verifies a Firebase ID token. Returns {ok:true, claims:{sub,email,email_verified,name}}
 * or a fail(). Split out so it can be tested without a session.
 */
function verifyFirebaseIdToken(idToken) {
  var props = PropertiesService.getScriptProperties();
  var projectId = props.getProperty('FIREBASE_PROJECT_ID');
  var apiKey = props.getProperty('FIREBASE_API_KEY');
  if (!projectId || !apiKey) {
    // Fail closed. Without a project id there is nothing to check `aud` against,
    // and an unchecked `aud` means any Firebase token from any project is taken.
    return fail('Mwakete account sign-in is not configured on this site yet');
  }
  if (!idToken) return fail('Sign-in failed - no token received');

  // 1) Cheap pre-checks from the (not-yet-verified) payload. Forgeable alone,
  //    but the signature is checked in step 2; these pin the project + expiry.
  var payload = decodeFirebaseJwtPayload_(idToken);
  if (!payload) return fail('Sign-in failed - please try again');
  if (String(payload.aud) !== String(projectId)) return fail('Sign-in failed - please try again');
  if (String(payload.iss) !== FIREBASE_ISSUER_PREFIX + projectId) return fail('Sign-in failed - please try again');
  if (!(Number(payload.exp) * 1000 > Date.now())) return fail('That sign-in expired. Please try again.');

  // 2) Authoritative check: hand the token to Google. accounts:lookup verifies
  //    the RSA signature and the project binding and returns the account record.
  var response;
  try {
    response = UrlFetchApp.fetch(FIREBASE_LOOKUP_URL + encodeURIComponent(apiKey), {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ idToken: idToken }),
      muteHttpExceptions: true
    });
  } catch (e) {
    return fail('Could not reach Google to check your sign-in. Please try again.');
  }
  if (response.getResponseCode() !== 200) return fail('Sign-in failed - please try again');

  var data;
  try {
    data = JSON.parse(response.getContentText());
  } catch (e) {
    return fail('Sign-in failed - please try again');
  }
  var user = data && data.users && data.users[0];
  if (!user) return fail('Sign-in failed - please try again');
  // localId is the stable Firebase uid a link is keyed on (never the email).
  if (!user.localId || String(user.localId) !== String(payload.sub)) return fail('Sign-in failed - please try again');
  if (user.emailVerified !== true) {
    return fail('That account has no verified email address, so it cannot be used to sign in here.');
  }
  if (!user.email) return fail('That account did not share an email address');

  return {
    ok: true,
    claims: {
      sub: String(user.localId),
      email: user.email,
      email_verified: true,
      name: String(user.displayName || '')
    }
  };
}

/**
 * PHASE 0 PROBE. Verifies a Firebase ID token and echoes the trusted identity
 * back to the token holder. Issues no session and writes no account - it only
 * proves the bridge works end-to-end against a real token after deploy.
 * Phase 1 replaces this with firebaseSignIn -> resolveProviderSignIn.
 * body: { idToken }
 */
function actionFirebaseVerify(body) {
  body = body || {};
  var verified = verifyFirebaseIdToken(body.idToken);
  if (!verified.ok) return verified;

  var claims = verified.claims;
  var email = normalizeEmail(claims.email);

  // Limit even the probe: it makes one Google call per request.
  if (rateLimitHit('ratelimit:firebaseverify:' + email, FIREBASE_SIGNIN_MAX, FIREBASE_SIGNIN_WINDOW_SECONDS)) {
    return fail('Too many attempts. Please wait a few minutes and try again.');
  }

  return ok({
    uid: String(claims.sub),
    email: email,
    emailVerified: true,
    name: String(claims.name || '')
  });
}

/**
 * PHASE 1 (Milestone A). Sign in (or sign up, or link from the account page) a
 * CUSTOMER with a Firebase ID token. Customer-level only, exactly like
 * actionGoogleSignIn (CustomerOAuth.gs) - it never signs a vendor into an
 * existing store, which would bypass vendor 2FA. The account rules (an identity
 * seen before signs in to its own account; a new identity whose email matches
 * an existing account is NOT merged automatically - the shopper proves that
 * account first) live in resolveProviderSignIn (CustomerIdentities.gs). A
 * Firebase-verified email counts as confirmed (verifyFirebaseIdToken has
 * already refused any token whose emailVerified is not true), so no emailed
 * code is needed to create the account. The migration's own 2FA step-up
 * (owner decision, 15 Dec) is layered on top of this in the POS flow, not here.
 * body: { idToken, customerToken? }
 */
function actionFirebaseSignIn(body) {
  body = body || {};
  var verified = verifyFirebaseIdToken(body.idToken);
  if (!verified.ok) return verified;

  var claims = verified.claims;
  var email = normalizeEmail(claims.email);

  if (rateLimitHit('ratelimit:firebasesignin:' + email, FIREBASE_SIGNIN_MAX, FIREBASE_SIGNIN_WINDOW_SECONDS)) {
    return fail('Too many sign-in attempts. Please wait a few minutes and try again.');
  }

  return resolveProviderSignIn({
    provider: 'firebase',
    providerUserId: String(claims.sub),
    email: email,
    emailVerified: true,
    name: String(claims.name || '')
  }, body);
}
