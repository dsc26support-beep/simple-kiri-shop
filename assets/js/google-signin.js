/**
 * Google Sign-In button for the customer login page.
 *
 * Customers only. Vendors sign in with username + password + 2FA - see
 * apps-script/CustomerOAuth.gs for why. owner/login.html loads it only so a
 * signed-in SHOPPER can switch shopper accounts; it never signs in a store.
 *
 * Pages that load this file need different things after a successful sign-in:
 *
 *   customer-login.html - signing in IS the task, so go where they were headed.
 *   checkout.html       - the order is already placed and the screen says
 *                         "CALL SELLER NOW". Navigating away from that would be
 *                         actively harmful, so that page supplies
 *                         window.onCustomerSignedIn and nothing redirects.
 *   owner/login.html     - stays put too (the register form may be half
 *                         filled in); onCustomerSignedIn updates the note.
 *
 * checkout.html also needs the button rendered LATE: its block starts hidden
 * inside the confirmation section, and Google measures the container when
 * renderButton runs, so rendering into a display:none parent can leave a
 * zero-height button. That page sets window.GOOGLE_SIGNIN_DEFER and calls
 * initGoogleSignIn() itself once the block is on screen.
 *
 * Degrades quietly, in this order:
 *   no GOOGLE_CLIENT_ID configured -> the whole block stays hidden
 *   Google's script blocked/offline -> the block stays hidden
 * Either way the email-code form and the guest button are untouched, so a
 * shopper is never left with no way in. That matters more than the button:
 * this site is used on slow and filtered connections where a third-party
 * script failing to load is an ordinary Tuesday.
 */

var GSI_SRC = 'https://accounts.google.com/gsi/client';
// How much wider than its purple box Google's button is drawn - see below.
var GSI_TUCK = 16;

function initGoogleSignIn() {
  var wrap = document.getElementById('google-signin-wrap');
  if (!wrap) return;

  var clientId = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.GOOGLE_CLIENT_ID) || '';
  // The sign-in page holds this button's place while it loads (data-reserve).
  var giveUpPlace = function () { wrap.removeAttribute('data-reserve'); };
  if (!clientId) { giveUpPlace(); return; }  // stays hidden - nothing to configure against
  var waited = setTimeout(giveUpPlace, 8000); // a blocked script may never answer

  loadGsiScript(function (loaded) {
    clearTimeout(waited);
    if (!loaded || !window.google || !google.accounts || !google.accounts.id) { giveUpPlace(); return; }
    try {
      google.accounts.id.initialize({
        client_id: clientId,
        callback: onGoogleCredential,
        // The One Tap prompt is deliberately off. It appears unbidden over the
        // page, and on a shared phone it invites signing in as whoever used it
        // last.
        auto_select: false,
        cancel_on_tap_outside: true
      });
      // Shown BEFORE renderButton, not after. Google measures the container it
      // is handed, and a container inside a [hidden] parent measures 0 - which
      // produced a zero-height button on the checkout confirmation screen,
      // where this block is revealed late. Put back on failure.
      wrap.hidden = false;
      var host = document.getElementById('google-signin-btn');
      // The host is a 240px purple pill on every page (styles.css). Google
      // draws its grey pill a few pixels inside the width it is given, which
      // showed as a white gap inside the purple (owner request, Oct 2026), so
      // ask for GSI_TUCK more than the box: the box centres and clips it, and
      // Google's edge lands under the purple line. Google accepts 200-400px.
      var outer = host.offsetWidth || 240;
      // Customer sign-in (owner request, Oct 2026): Google's button is drawn
      // invisibly over our own "Continue with Google", stretched to cover it,
      // so every button in the stack looks the same and the tap is Google's.
      if (host.hasAttribute('data-overlay')) {
        google.accounts.id.renderButton(host, {
          theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular',
          width: Math.max(200, Math.min(400, outer))
        });
        fitGoogleOverlay(host);
        window.addEventListener('resize', function () { fitGoogleOverlay(host); });
        return;
      }
      google.accounts.id.renderButton(host, {
        theme: 'outline',
        size: 'large',
        width: Math.max(200, Math.min(400, outer + GSI_TUCK)),
        text: 'continue_with',
        // Pill ends, like every Mwakete button (owner request, Oct 2026).
        shape: 'pill'
      });
    } catch (e) {
      wrap.hidden = true;   // a half-rendered Google button is worse than none
      giveUpPlace();
    }
  });
}

// Scales Google's (invisible) button to cover the whole of ours, so a tap
// anywhere on "Continue with Google" lands on Google's own button.
function fitGoogleOverlay(host) {
  requestAnimationFrame(function () {
    var inner = host.firstElementChild;
    if (!inner) return;
    inner.style.transform = 'none';
    var w = inner.offsetWidth || 1;
    var h = inner.offsetHeight || 1;
    inner.style.transformOrigin = 'center center';
    inner.style.transform = 'scale(' + Math.max(1, host.offsetWidth / w) + ',' + Math.max(1, host.offsetHeight / h) + ')';
  });
}

function loadGsiScript(done) {
  if (window.google && window.google.accounts && window.google.accounts.id) return done(true);
  var existing = document.querySelector('script[src="' + GSI_SRC + '"]');
  if (existing) {
    existing.addEventListener('load', function () { done(true); });
    existing.addEventListener('error', function () { done(false); });
    return;
  }
  var s = document.createElement('script');
  s.src = GSI_SRC;
  s.async = true;
  s.defer = true;
  s.onload = function () { done(true); };
  s.onerror = function () { done(false); };
  document.head.appendChild(s);
}

async function onGoogleCredential(response) {
  var errorEl = document.getElementById('google-signin-error');
  var wrap = document.getElementById('google-signin-wrap');
  if (errorEl) errorEl.textContent = '';
  if (!response || !response.credential) {
    if (errorEl) errorEl.textContent = 'Google sign-in did not complete. Please try again.';
    return;
  }

  if (wrap) wrap.classList.add('is-busy');
  var res = await Api.post('googleSignIn', providerSignInBody({ credential: response.credential }));
  if (wrap) wrap.classList.remove('is-busy');
  handleProviderResult(res, errorEl, 'Google');
}

/**
 * The request body for a Google / Facebook sign-in. On the account page
 * (window.PROVIDER_LINK_MODE) it carries the shopper's session, so the server
 * links the identity to that account instead of signing in.
 */
function providerSignInBody(body) {
  if (window.PROVIDER_LINK_MODE && typeof CustomerAuth !== 'undefined' && CustomerAuth.getToken()) {
    body.customerToken = CustomerAuth.getToken();
  }
  return body;
}

/**
 * What the server decided after checking a Google or Facebook sign-in
 * (CustomerIdentities.gs). Shared by facebook-signin.js.
 *   linkRequired - the email belongs to an existing account: the shopper
 *                  signs in to it once and the identity is linked then.
 *   linked       - account page: linked to the signed-in account.
 *   verifyPendingToken / needsEmail - a new account whose email Mwakete
 *                  still has to confirm (Facebook).
 */
function handleProviderResult(res, errorEl, label) {
  if (!res.ok) {
    if (errorEl) errorEl.textContent = res.error || 'Could not sign you in with ' + label + '.';
    return;
  }
  if (res.linkRequired) {
    if (typeof window.onProviderLinkRequired === 'function') { window.onProviderLinkRequired(res); return; }
    if (errorEl) errorEl.textContent = 'You already have a Mwakete account with ' + res.sentTo +
      '. Sign in to it with your email first, then link ' + label + ' from My Account.';
    return;
  }
  if (res.linked && !res.token) {
    if (typeof window.onProviderLinked === 'function') window.onProviderLinked(res);
    return;
  }
  if ((res.verifyPendingToken || res.needsEmail) && typeof window.onProviderNeedsEmail === 'function') {
    window.onProviderNeedsEmail(res);
    return;
  }
  CustomerAuth.saveSession(res.token, res.customer);
  // A page that wants to stay where it is says so. Checkout does: its
  // confirmation screen is the only place the order summary and the seller's
  // number exist.
  if (typeof window.onCustomerSignedIn === 'function') {
    window.onCustomerSignedIn(res.customer);
    return;
  }
  // nextDest() lives in customer-login.js, which is loaded on this page before
  // this file. Reused rather than reimplemented: a second redirect allowlist
  // that disagreed with the first is how one of them ends up being the wrong
  // one, and this is a login page - an open redirect here is a phishing tool.
  window.location.href = typeof nextDest === 'function' ? nextDest() : 'customer-dashboard.html';
}

document.addEventListener('DOMContentLoaded', function () {
  if (window.GOOGLE_SIGNIN_DEFER) return;   // the page will call it when ready
  initGoogleSignIn();
});
