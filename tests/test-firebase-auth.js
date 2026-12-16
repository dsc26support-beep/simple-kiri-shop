// Firebase ID-token verification, run against the REAL FirebaseAuth.gs.
//
// Phase 0 of the POS <-> marketplace account funnel. Every check in
// verifyFirebaseIdToken is load-bearing: dropping any makes the endpoint
// forgeable. The `aud` check is the one that matters most - without it a token
// minted for ANY other Firebase project would be accepted. So each check gets a
// test that FAILS if the check is removed, not just a happy-path test.
//
// Google is never contacted. UrlFetchApp (accounts:lookup) and the JWT decode
// (Utilities) are stubbed, which is what lets a forged token/response be fed in.
const fs = require('fs');
const vm = require('vm');
const R = []; const ok = (n, c, e) => R.push([c ? 'PASS' : 'FAIL', n, e || '']);
const REPO = '/home/user/simple-kiri-shop/';

const src = fs.readFileSync(REPO + 'apps-script/FirebaseAuth.gs', 'utf8');

const PROJECT = 'mwakete-pos';
const future = () => Math.floor(Date.now() / 1000) + 3600;
const b64url = (s) => Buffer.from(s).toString('base64url');

function goodPayload(over) {
  return Object.assign({
    aud: PROJECT,
    iss: 'https://securetoken.google.com/' + PROJECT,
    exp: future(),
    sub: 'fb-uid-1'
  }, over || {});
}
function goodUser(over) {
  return Object.assign({
    localId: 'fb-uid-1',
    email: 'Aroita@Example.com',
    emailVerified: true,
    displayName: 'Aroita T'
  }, over || {});
}
function mkToken(payload) {
  const header = { alg: 'RS256', typ: 'JWT' };
  return b64url(JSON.stringify(header)) + '.' + b64url(JSON.stringify(payload)) + '.sig';
}

// Builds a sandbox where accounts:lookup returns exactly `user`.
function makeCtx(opts) {
  opts = opts || {};
  const calls = { fetched: [] };
  const token = 'token' in opts ? opts.token : mkToken(opts.payload || goodPayload());
  const ctx = {
    String, Number, Boolean, JSON, Date, Math, encodeURIComponent,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => {
          if (k === 'FIREBASE_PROJECT_ID') return 'projectId' in opts ? opts.projectId : PROJECT;
          if (k === 'FIREBASE_API_KEY') return 'apiKey' in opts ? opts.apiKey : 'AIza-test-key';
          return null;
        }
      })
    },
    Utilities: {
      base64DecodeWebSafe: (seg) => Buffer.from(String(seg), 'base64url'),
      newBlob: (buf) => ({ getDataAsString: () => Buffer.from(buf).toString('utf8') })
    },
    UrlFetchApp: {
      fetch: (url, params) => {
        calls.fetched.push({ url, params });
        if (opts.throwOnFetch) throw new Error('network down');
        return {
          getResponseCode: () => (opts.status === undefined ? 200 : opts.status),
          getContentText: () => (opts.raw !== undefined ? opts.raw
            : JSON.stringify({ users: 'user' in opts ? (opts.user ? [opts.user] : []) : [goodUser()] }))
        };
      }
    },
    normalizeEmail: (e) => String(e || '').trim().toLowerCase(),
    rateLimitHit: () => !!opts.rateLimited,
    resolveProviderSignIn: (profile, body) => { calls.resolved = { profile, body }; return { ok: true, signedIn: true, customer: { CustomerId: 'c1' } }; },
    fail: (msg) => ({ ok: false, error: msg }),
    ok: (data) => Object.assign({ ok: true }, data),
    __calls: calls,
    __token: token
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx;
}

// ---------------- the aud check: the one that must never be dropped ---------
{
  const ctx = makeCtx({ payload: goodPayload({ aud: 'some-other-project' }) });
  const res = ctx.verifyFirebaseIdToken(ctx.__token);
  ok('a token minted for a DIFFERENT Firebase project is refused', res.ok === false, JSON.stringify(res));
  ok('and it never calls Google once aud is wrong', ctx.__calls.fetched.length === 0);
}
{
  const ctx = makeCtx({});
  const res = ctx.verifyFirebaseIdToken(ctx.__token);
  ok('a token for THIS project is accepted', res.ok === true, JSON.stringify(res));
  ok('and returns the uid from the authoritative lookup', res.ok && res.claims.sub === 'fb-uid-1', JSON.stringify(res));
}

// ---------------- fails closed when unconfigured ----------------------------
{
  const ctx = makeCtx({ projectId: null });
  const res = ctx.verifyFirebaseIdToken(ctx.__token);
  ok('with no FIREBASE_PROJECT_ID it refuses rather than allows', res.ok === false, JSON.stringify(res));
  ok('and it never even calls Google', ctx.__calls.fetched.length === 0);
}
{
  const ctx = makeCtx({ apiKey: null });
  const res = ctx.verifyFirebaseIdToken(ctx.__token);
  ok('with no FIREBASE_API_KEY it refuses rather than allows', res.ok === false, JSON.stringify(res));
  ok('and it never even calls Google', ctx.__calls.fetched.length === 0);
}

// ---------------- issuer, expiry (cheap payload pre-checks) -----------------
{
  const ctx = makeCtx({ payload: goodPayload({ iss: 'https://securetoken.google.com/evil' }) });
  ok('a token from a foreign issuer is refused', ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}
{
  const ctx = makeCtx({ payload: goodPayload({ exp: Math.floor(Date.now() / 1000) - 60 }) });
  ok('an expired token is refused', ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}
{
  const ctx = makeCtx({ token: 'not-a-jwt' });
  ok('a malformed token (not 3 segments) is refused before any network call',
    ctx.verifyFirebaseIdToken('not-a-jwt').ok === false && ctx.__calls.fetched.length === 0);
}

// ---------------- the authoritative lookup --------------------------------
{
  const ctx = makeCtx({ user: goodUser({ emailVerified: false }) });
  const res = ctx.verifyFirebaseIdToken(ctx.__token);
  ok('an UNVERIFIED email (from the lookup) is refused', res.ok === false, JSON.stringify(res));
}
{
  const ctx = makeCtx({ user: null }); // lookup returns no users
  ok('a token the lookup does not recognise is refused', ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}
{
  const ctx = makeCtx({ user: goodUser({ localId: 'someone-else' }) });
  ok('a lookup whose uid does not match the token sub is refused',
    ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}
{
  const ctx = makeCtx({ user: goodUser({ email: '' }) });
  ok('a verified account with no email is refused', ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}

// ---------------- transport failures never become a sign-in ----------------
{
  const ctx = makeCtx({ status: 400, raw: '{"error":{"message":"INVALID_ID_TOKEN"}}' });
  ok('a non-200 from Google is refused', ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}
{
  const ctx = makeCtx({ raw: 'not json at all' });
  ok('an unparseable response is refused', ctx.verifyFirebaseIdToken(ctx.__token).ok === false);
}
{
  const ctx = makeCtx({ throwOnFetch: true });
  const res = ctx.verifyFirebaseIdToken(ctx.__token);
  ok('a network failure is refused, and says so in plain words', res.ok === false && /try again/i.test(res.error), res.error);
}
{
  const ctx = makeCtx({});
  ok('an empty credential is refused before any network call',
    ctx.verifyFirebaseIdToken('').ok === false && ctx.__calls.fetched.length === 0);
}

// ---------------- the api key is url-encoded; the token goes in the body ----
{
  const ctx = makeCtx({ apiKey: 'a b&c=d' });
  ctx.verifyFirebaseIdToken(ctx.__token);
  const call = ctx.__calls.fetched[0] || {};
  ok('the api key is url-encoded into the query', String(call.url).indexOf('a%20b%26c%3Dd') !== -1, call.url);
  ok('the token is POSTed in the body, not the url',
    call.params && call.params.method === 'post' && /idToken/.test(String(call.params.payload)), JSON.stringify(call.params));
}

// ---------------- error messages must not leak which check failed ----------
{
  const wrongAud = makeCtx({ payload: goodPayload({ aud: 'other' }) });
  const wrongIss = makeCtx({ payload: goodPayload({ iss: 'other' }) });
  const a = wrongAud.verifyFirebaseIdToken(wrongAud.__token).error;
  const i = wrongIss.verifyFirebaseIdToken(wrongIss.__token).error;
  ok('a wrong audience and a wrong issuer give the SAME message', a === i, a + ' | ' + i);
}

// ---------------- the probe echoes identity but writes nothing --------------
{
  const ctx = makeCtx({});
  const res = ctx.actionFirebaseVerify({ idToken: ctx.__token });
  ok('actionFirebaseVerify returns the verified identity', res.ok === true && res.uid === 'fb-uid-1' && res.emailVerified === true, JSON.stringify(res));
  ok('and normalises the email', res.ok && res.email === 'aroita@example.com', JSON.stringify(res));
}
{
  const ctx = makeCtx({ rateLimited: true });
  ok('the probe is rate-limited', ctx.actionFirebaseVerify({ idToken: ctx.__token }).ok === false);
}

// ---------------- actionFirebaseSignIn feeds resolveProviderSignIn (Phase 1) --
{
  const ctx = makeCtx({});
  const res = ctx.actionFirebaseSignIn({ idToken: ctx.__token });
  const p = ctx.__calls.resolved && ctx.__calls.resolved.profile;
  ok('a valid token reaches resolveProviderSignIn as a firebase identity',
    !!p && p.provider === 'firebase' && p.providerUserId === 'fb-uid-1' && p.emailVerified === true, JSON.stringify(p));
  ok('with the normalised email', !!p && p.email === 'aroita@example.com', JSON.stringify(p));
  ok('and returns resolveProviderSignIn\'s result', res.ok === true, JSON.stringify(res));
}
{
  const ctx = makeCtx({ user: goodUser({ emailVerified: false }) });
  const res = ctx.actionFirebaseSignIn({ idToken: ctx.__token });
  ok('an UNVERIFIED token is refused and never reaches resolveProviderSignIn',
    res.ok === false && !ctx.__calls.resolved, JSON.stringify(res));
}
{
  const ctx = makeCtx({ projectId: null });
  const res = ctx.actionFirebaseSignIn({ idToken: ctx.__token });
  ok('firebaseSignIn fails closed when unconfigured, before resolving', res.ok === false && !ctx.__calls.resolved);
}
{
  const ctx = makeCtx({ rateLimited: true });
  const res = ctx.actionFirebaseSignIn({ idToken: ctx.__token });
  ok('firebaseSignIn is rate-limited before resolving', res.ok === false && !ctx.__calls.resolved);
}

// ---------------- the probe is unchanged; no direct session/Owners access ----
{
  ok('FirebaseAuth.gs never issues a session directly (resolveProviderSignIn does)', !/issueSession\s*\(/.test(src));
  ok('and firebaseSignIn now wires resolveProviderSignIn (Milestone A)', /resolveProviderSignIn\s*\(/.test(src));
  ok('and never touches the Owners sheet (customer-level only)', !/['"]Owners['"]/.test(src));
}

let pass = 0;
for (const [s, n, e] of R) { if (s === 'PASS') pass++; console.log(`${s}  ${n}${e ? '  [' + e + ']' : ''}`); }
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
