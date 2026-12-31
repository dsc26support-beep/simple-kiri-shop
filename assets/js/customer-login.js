document.addEventListener('DOMContentLoaded', init);

// Sign in by an emailed one-tap link (the default, owner request Nov 2026) or
// by password ("Use a password instead").
let loginMode = 'link';

/** Switches Sign in between the emailed link and a password. */
function setLoginMode(mode, focus) {
  loginMode = mode === 'password' ? 'password' : 'link';
  const pw = loginMode === 'password';
  const $ = (id) => document.getElementById(id);
  $('login-password-field').hidden = !pw;
  $('login-form').classList.toggle('is-password', pw);
  // The helper line and the link / password switch were removed from the
  // page (owner, 9 Nov 2026); a password still comes up after Google finds
  // an account that has one (onProviderLinkRequired).
  ['login-mode-note', 'login-use-password'].forEach((id) => { if ($(id)) $(id).hidden = pw; });
  if ($('login-use-link')) $('login-use-link').hidden = !pw;
  $('login-submit').textContent = pw ? 'Sign in' : 'Email me a sign-in link';
  $('login-error').textContent = '';
  if (!pw) $('login-password').value = '';
  refreshReady();
  if (focus) (pw && emailLooksValid($('login-email').value) ? $('login-password') : $('login-email')).focus();
}

// The browser's handles on codes the server has emailed (never the code itself).
const pending = { login: null, signup: null, reset: null };
// What the login code form is doing: 'login' (Email me a code) or 'verify'
// (confirming the email a Facebook sign-up came with).
let loginCodeMode = 'login';
// Reset by the emailed link rather than a typed code.
let resetLinkToken = '';
// Google / Facebook found an existing account with this email: the next
// password or code sign-in also links it (CustomerIdentities.gs rule 2).
let providerLinkToken = '';

function init() {
  const link = window.__authLink || {};
  // Already signed in? Skip straight to where they were headed - unless they
  // came from an emailed link, which still has to be used.
  if (CustomerAuth.isLoggedIn() && !link.verify && !link.reset && !link.signin) {
    window.location.href = nextDest();
    return;
  }

  const showSignup = document.getElementById('show-signup');
  if (showSignup) showSignup.addEventListener('click', () => {
    showTab('signup');
    document.getElementById('signup-name').focus();
  });
  document.getElementById('show-signin').addEventListener('click', () => showTab('signin'));

  document.getElementById('email-continue').addEventListener('click', () => {
    openEmailForm();
    document.getElementById('login-email').focus();
  });
  document.getElementById('login-form').addEventListener('submit', (e) => (loginMode === 'password' ? onPasswordLogin(e) : onLoginRequest(e)));
  const usePw = document.getElementById('login-use-password');
  const useLink = document.getElementById('login-use-link');
  if (usePw) usePw.addEventListener('click', () => setLoginMode('password', true));
  if (useLink) useLink.addEventListener('click', () => setLoginMode('link', true));
  document.getElementById('login-forgot').addEventListener('click', () => showReset(document.getElementById('login-email').value.trim()));
  document.getElementById('login-code-form').addEventListener('submit', onLoginVerify);
  document.getElementById('login-back').addEventListener('click', resetLogin);

  document.getElementById('signup-form').addEventListener('submit', onSignupRequest);
  document.getElementById('signup-code-form').addEventListener('submit', onSignupVerify);
  document.getElementById('signup-back').addEventListener('click', resetSignup);

  document.getElementById('reset-request-form').addEventListener('submit', onResetRequest);
  document.getElementById('reset-form').addEventListener('submit', onResetSubmit);
  document.querySelectorAll('.reset-cancel').forEach((b) => b.addEventListener('click', () => showTab('signin')));

  document.querySelectorAll('.password-toggle').forEach((b) => b.addEventListener('click', togglePassword));
  document.querySelectorAll('.resend-btn').forEach((b) => b.addEventListener('click', onResend));

  if (getQueryParam('tab') === 'signup') showTab('signup');

  prefillRememberedEmail();
  prefillSignupEmail();

  // The main button and the Terms line wait until what is typed looks right.
  const card = document.querySelector('.auth-card--customer');
  card.addEventListener('input', refreshReady);
  card.addEventListener('change', refreshReady);
  card.addEventListener('focusout', explainProblem);
  // Tabs and the code step switch by class; follow them.
  new MutationObserver(refreshReady).observe(card, { subtree: true, attributes: true, attributeFilter: ['class'] });
  refreshReady();
  // A browser may fill a saved email in after load without an input event.
  setTimeout(refreshReady, 700);

  if (link.verify) useVerifyLink(link.verify);
  else if (link.reset) useResetLink(link.reset);
  else if (link.signin) useSigninLink(link.signin);
}

function emailLooksValid(value) {
  const v = String(value || '').trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

const PASSWORD_MIN = 8;
// With the button hidden until the form is right, a shopper who leaves a
// field filled in wrongly is told why straight away (the same wording the
// submit checks use).
// The "Please check your email..." hint was removed (owner, 23 Nov 2026): the
// sign-in button only appears once the email is valid, so the message was
// redundant. Kept as an empty string so the existing guards still short-circuit
// on an invalid email; they just show nothing.
const EMAIL_PROBLEM = '';
const PASSWORD_PROBLEM = 'Your password needs at least 8 characters.';
function explainProblem(e) {
  const el = e.target;
  const value = (el.value || '').trim();
  if (!value) return;
  const errorId = el.closest('#login-form') ? 'login-error' : el.closest('#signup-form') ? 'signup-error' : '';
  if (!errorId) return;
  let problem = '';
  if ((el.id === 'login-email' || el.id === 'signup-email') && !emailLooksValid(value)) problem = EMAIL_PROBLEM;
  if (el.id === 'signup-password' && el.value.length < PASSWORD_MIN) problem = PASSWORD_PROBLEM;
  if (problem) document.getElementById(errorId).textContent = problem;
}

/**
 * Owner request (Oct 2026): the main button and the Terms line appear only
 * once the form is filled in correctly - email and password on Sign In; name,
 * email and password on Create Account. Once a code has been sent, the Terms
 * line stays. The submit handlers still check everything themselves.
 */
function refreshReady() {
  const $ = (id) => document.getElementById(id);
  const loginReady = emailLooksValid($('login-email').value) && (loginMode === 'link' || !!$('login-password').value);
  const signupReady = !!$('signup-name').value.trim() && emailLooksValid($('signup-email').value)
    && $('signup-password').value.length >= PASSWORD_MIN;
  $('login-form').classList.toggle('is-ready', loginReady);
  $('signup-form').classList.toggle('is-ready', signupReady);
  // Fixed now: take back the "please check" message.
  [['login-error', emailLooksValid($('login-email').value)], ['signup-error', signupReady]].forEach(([id, ready]) => {
    const err = $(id);
    if (ready && (err.textContent === EMAIL_PROBLEM || err.textContent === PASSWORD_PROBLEM)) err.textContent = '';
  });
  const onSignup = !$('panel-signup').classList.contains('hidden');
  const onReset = !$('panel-reset').classList.contains('hidden');
  const codeStep = !$('login-code-form').classList.contains('hidden') || !$('signup-code-form').classList.contains('hidden');
  document.querySelector('.auth-terms-reveal').classList.toggle('is-ready',
    codeStep || onReset || (onSignup ? signupReady : emailLooksValid($('login-email').value)));
}

function togglePassword(e) {
  const btn = e.currentTarget;
  const input = document.getElementById(btn.dataset.for);
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.innerHTML = show ? EYE_OFF_ICON_SVG : EYE_ICON_SVG;
  btn.setAttribute('aria-pressed', show ? 'true' : 'false');
  btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
}

/**
 * ?email= - set by the post-order prompt on the confirmation screen, so the
 * address on the new account matches the address on the order they just placed.
 * A typo'd second attempt is an account that never sees that order, since orders
 * are matched to a customer by email (Customers.gs, buildCustomerOrders).
 *
 * It is only ever written into a form field. It signs nobody in and looks
 * nothing up - the six-digit code still has to arrive in that mailbox - so a
 * hand-edited URL gains an attacker nothing. Shape-checked regardless, and it
 * never overwrites something already typed.
 */
function prefillSignupEmail() {
  const email = (getQueryParam('email') || '').trim();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
  const input = document.getElementById('signup-email');
  if (input && !input.value) input.value = email;
}

/**
 * The address this device signed in with last time. Filling it in saves typing
 * it again on a phone keyboard, which is the whole point; showing it with a way
 * out matters because these phones get shared.
 *
 * An email address alone signs nobody in - the password or the six-digit code
 * still has to match - so remembering it is a convenience, not a credential.
 */
function prefillRememberedEmail() {
  const email = CustomerAuth.getRememberedEmail && CustomerAuth.getRememberedEmail();
  if (!email) return;

  const input = document.getElementById('login-email');
  const note = document.getElementById('login-remembered');
  if (!input || !note) return;

  // Visibility of "Not you?" was already decided before first paint by the
  // inline script in the head (see customer-login.html), so nothing moves.
  input.value = email;

  document.getElementById('login-not-you').addEventListener('click', () => {
    CustomerAuth.forgetEmail();
    input.value = '';
    document.documentElement.classList.remove('has-remembered-email');
    input.focus();
  });
}

// Where to go after a successful sign in. Supports ?next= for returning to a
// page (e.g. checkout), but only same-site relative paths - never an absolute
// or off-site URL (open-redirect guard).
function nextDest() {
  const next = getQueryParam('next');
  if (next && !/^https?:/i.test(next) && !next.startsWith('//') && /^[a-zA-Z0-9_\-./?=&%+]+$/.test(next)) {
    return next;
  }
  return 'customer-dashboard.html';
}

/**
 * The email form waits behind "Continue with email" (owner request, Oct
 * 2026). Opened by that button, and by anything that needs the form: a
 * remembered email (set before first paint, in the head), an emailed link,
 * or Google/Facebook asking to sign in to an existing account first.
 */
function openEmailForm() {
  document.documentElement.classList.add('email-open');
}

function showTab(which) {
  const signin = which === 'signin';
  document.getElementById('panel-signin').classList.toggle('hidden', !signin);
  document.getElementById('panel-signup').classList.toggle('hidden', signin);
  document.getElementById('panel-reset').classList.add('hidden');
  const createLine = document.getElementById('auth-create-line');
  if (createLine) createLine.hidden = !signin;
  document.getElementById('auth-title').textContent = signin ? 'Sign in to Mwakete' : 'Create your Mwakete account';
  // Owner request (Oct 2026): Create Account is for making an account, so the
  // Guest button and the "or" line go; Sign In brings them back.
  document.documentElement.classList.toggle('auth-signup', !signin);
}

function signedIn(res) {
  CustomerAuth.saveSession(res.token, res.customer);
  window.location.href = nextDest();
}

/* ---------- "Send the code again" ---------- */

const resendTimers = {};
function startResendCooldown(which, seconds) {
  const btn = document.querySelector('.resend-btn[data-for="' + which + '"]');
  if (!btn) return;
  clearInterval(resendTimers[which]);
  let left = Math.max(1, Number(seconds) || 60);
  const tick = () => {
    if (left <= 0) {
      clearInterval(resendTimers[which]);
      btn.disabled = false;
      btn.textContent = 'Send the code again';
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Send again in ' + left + 's';
    left--;
  };
  tick();
  resendTimers[which] = setInterval(tick, 1000);
}

async function onResend(e) {
  const btn = e.currentTarget;
  const which = btn.dataset.for;
  const errorEl = document.getElementById(which === 'login' ? 'login-code-error' : which === 'signup' ? 'signup-code-error' : 'reset-error');
  errorEl.textContent = '';
  if (!pending[which]) return;
  const busyDone = setButtonBusy(btn, 'Sending');
  const res = await Api.post('resendCustomerCode', { pendingToken: pending[which], next: getQueryParam('next') || undefined });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not send the code again. Please try again.';
    return;
  }
  startResendCooldown(which, res.resendAfterSeconds);
}

function codeSentText(sentTo, doing) {
  return 'We emailed a 6-digit code to ' + sentTo + '. Enter it below to ' + doing +
    '. Not there after a minute? Check your spam or junk folder.';
}

/* ---------- Sign in ---------- */

async function onPasswordLogin(e) {
  e.preventDefault();
  const errorEl = document.getElementById('login-error');
  errorEl.textContent = '';
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!emailLooksValid(email)) { errorEl.textContent = EMAIL_PROBLEM; return; }
  if (!password) { errorEl.textContent = 'Enter your password - or use "Email me a sign-in link instead".'; return; }
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Signing in');
  const res = await Api.post('customerPasswordLogin', { email, password, providerLinkToken: providerLinkToken || undefined });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not sign you in. Please try again.';
    return;
  }
  signedIn(res);
}

async function onLoginRequest(e) {
  if (e) e.preventDefault();
  const errorEl = document.getElementById('login-error');
  errorEl.textContent = '';
  const email = document.getElementById('login-email').value.trim();
  if (!emailLooksValid(email)) {
    errorEl.textContent = EMAIL_PROBLEM;
    document.getElementById('login-email').focus();
    return;
  }
  const btn = document.getElementById('login-submit');
  const busyDone = setButtonBusy(btn, 'Sending');
  // The emailed link brings them back to where they were headed.
  const next = getQueryParam('next') || '';
  const res = await Api.post('loginCustomer', { email, next: next || undefined });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not send the link. Please try again.';
    return;
  }
  showLoginCode('login', res.pendingToken, res.sentTo || email, 'sign in', res.resendAfterSeconds);
  // Both are always said, whoever it is: the page may not tell whether an email has an account.
  document.getElementById('login-code-hint').innerHTML = `We sent an email to <strong>${escapeHtml(res.sentTo || email)}</strong>. Open it now.`
    + '<br><strong>New to Mwakete?</strong> It has a link to create your account. Tap that link; you need no code here.'
    + '<br><strong>Been here before?</strong> Tap its sign-in link, or type its 6-digit code below.';
}

function showLoginCode(mode, pendingToken, sentTo, doing, resendAfter) {
  loginCodeMode = mode;
  pending.login = pendingToken;
  document.getElementById('login-code-hint').textContent = codeSentText(sentTo, doing);
  document.querySelector('#login-code-form button[type="submit"]').textContent = mode === 'verify' ? 'Confirm email' : 'Verify & sign in';
  document.getElementById('login-form').classList.add('hidden');
  document.getElementById('login-code-form').classList.remove('hidden');
  startResendCooldown('login', resendAfter);
  document.getElementById('login-code').focus();
}

async function onLoginVerify(e) {
  e.preventDefault();
  const errorEl = document.getElementById('login-code-error');
  errorEl.textContent = '';
  const code = document.getElementById('login-code').value.trim();
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Checking');
  const res = await Api.post(loginCodeMode === 'verify' ? 'verifyCustomerEmail' : 'verifyCustomerLogin',
    { token: pending.login, code, providerLinkToken: providerLinkToken || undefined });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not verify the code.';
    return;
  }
  signedIn(res);
}

function resetLogin() {
  pending.login = null;
  loginCodeMode = 'login';
  document.getElementById('login-code-form').classList.add('hidden');
  document.getElementById('login-form').classList.remove('hidden');
  document.getElementById('login-code').value = '';
  document.getElementById('login-code-error').textContent = '';
}

/* ---------- Create account ---------- */

async function onSignupRequest(e) {
  e.preventDefault();
  const errorEl = document.getElementById('signup-error');
  errorEl.textContent = '';
  const name = document.getElementById('signup-name').value.trim();
  const email = document.getElementById('signup-email').value.trim();
  const password = document.getElementById('signup-password').value;
  if (!name || !email || !password) {
    errorEl.textContent = 'Please fill in your name, email and a password.';
    return;
  }
  if (!emailLooksValid(email)) { errorEl.textContent = EMAIL_PROBLEM; return; }
  if (password.length < PASSWORD_MIN) { errorEl.textContent = PASSWORD_PROBLEM; return; }
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Sending');
  const res = await Api.post('registerCustomer', { name, email, password, next: getQueryParam('next') || undefined });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not send a code. Please try again.';
    return;
  }
  pending.signup = res.pendingToken;
  document.getElementById('signup-code-hint').textContent = codeSentText(res.sentTo || email, 'finish') +
    ' You can also tap the link in that email.';
  document.getElementById('signup-form').classList.add('hidden');
  document.getElementById('signup-code-form').classList.remove('hidden');
  startResendCooldown('signup', res.resendAfterSeconds);
  document.getElementById('signup-code').focus();
}

async function onSignupVerify(e) {
  e.preventDefault();
  const errorEl = document.getElementById('signup-code-error');
  errorEl.textContent = '';
  const code = document.getElementById('signup-code').value.trim();
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Checking');
  const res = await Api.post('verifyCustomerEmail', { token: pending.signup, code });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not verify the code.';
    return;
  }
  signedIn(res);
}

function resetSignup() {
  pending.signup = null;
  document.getElementById('signup-code-form').classList.add('hidden');
  document.getElementById('signup-form').classList.remove('hidden');
  document.getElementById('signup-code').value = '';
  document.getElementById('signup-code-error').textContent = '';
}

/* ---------- Forgot password ---------- */

function showReset(email) {
  openEmailForm();
  document.getElementById('panel-signin').classList.add('hidden');
  document.getElementById('panel-signup').classList.add('hidden');
  document.getElementById('panel-reset').classList.remove('hidden');
  const createLine = document.getElementById('auth-create-line');
  if (createLine) createLine.hidden = true;
  document.getElementById('reset-request-form').classList.remove('hidden');
  document.getElementById('reset-form').classList.add('hidden');
  document.getElementById('auth-title').textContent = 'Set a new password';
  if (email && emailLooksValid(email)) document.getElementById('reset-email').value = email;
  document.getElementById('reset-email').focus();
}

async function onResetRequest(e) {
  e.preventDefault();
  const errorEl = document.getElementById('reset-request-error');
  errorEl.textContent = '';
  const email = document.getElementById('reset-email').value.trim();
  if (!emailLooksValid(email)) { errorEl.textContent = EMAIL_PROBLEM; return; }
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Sending');
  const res = await Api.post('requestCustomerPasswordReset', { email });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not send a code. Please try again.';
    return;
  }
  pending.reset = res.pendingToken;
  resetLinkToken = '';
  document.getElementById('reset-hint').textContent = codeSentText(res.sentTo || email, 'set your new password') +
    ' If there is no Mwakete account for this email, we told that address instead.';
  document.getElementById('reset-code-field').hidden = false;
  document.getElementById('reset-request-form').classList.add('hidden');
  document.getElementById('reset-form').classList.remove('hidden');
  startResendCooldown('reset', res.resendAfterSeconds);
  document.getElementById('reset-code').focus();
}

async function onResetSubmit(e) {
  e.preventDefault();
  const errorEl = document.getElementById('reset-error');
  errorEl.textContent = '';
  const newPassword = document.getElementById('reset-password').value;
  const code = document.getElementById('reset-code').value.trim();
  if (newPassword.length < PASSWORD_MIN) { errorEl.textContent = PASSWORD_PROBLEM; return; }
  if (!resetLinkToken && !code) { errorEl.textContent = 'Enter the 6-digit code we emailed you.'; return; }
  const btn = e.target.querySelector('button[type="submit"]');
  const busyDone = setButtonBusy(btn, 'Saving');
  const res = await Api.post('resetCustomerPassword', resetLinkToken
    ? { linkToken: resetLinkToken, newPassword }
    : { token: pending.reset, code, newPassword });
  busyDone();
  if (!res.ok) {
    errorEl.textContent = res.error || 'Could not save your password. Please try again.';
    return;
  }
  signedIn(res);
}

/* ---------- The links in our emails ---------- */

async function useVerifyLink(linkToken) {
  showTab('signin');
  openEmailForm();
  const note = document.getElementById('provider-link-note');
  note.textContent = 'Confirming your email…';
  note.hidden = false;
  const res = await Api.post('verifyCustomerEmail', { linkToken });
  if (res.ok) {
    note.textContent = 'Email confirmed. Signing you in…';
    signedIn(res);
    return;
  }
  note.hidden = true;
  document.getElementById('login-error').textContent = res.error || 'That link did not work. Sign in, or create your account again.';
}

async function useSigninLink(linkToken) {
  showTab('signin');
  openEmailForm();
  const note = document.getElementById('provider-link-note');
  note.textContent = 'Signing you in…';
  note.hidden = false;
  const res = await Api.post('verifyCustomerLogin', { linkToken });
  if (res.ok) { signedIn(res); return; }
  note.hidden = true;
  document.getElementById('login-error').textContent = res.error || 'That sign-in link did not work. Send a new one below.';
}

async function useResetLink(linkToken) {
  showReset('');
  const res = await Api.post('checkCustomerLink', { linkToken });
  if (!res.ok || res.purpose !== 'reset') {
    document.getElementById('reset-request-error').textContent =
      (res && res.error) || 'That link is invalid or has expired. Request a new one below.';
    return;
  }
  resetLinkToken = linkToken;
  document.getElementById('reset-hint').textContent = 'Choose a new password for ' + res.sentTo + '.';
  document.getElementById('reset-code-field').hidden = true;
  document.querySelector('.resend-btn[data-for="reset"]').hidden = true;
  document.getElementById('reset-request-form').classList.add('hidden');
  document.getElementById('reset-form').classList.remove('hidden');
  document.getElementById('reset-password').focus();
}

/* ---------- After Google / Facebook (google-signin.js, facebook-signin.js) ---------- */

/** The provider's email matches an account here: prove it, then it links. */
window.onProviderLinkRequired = function (res) {
  const label = res.provider === 'facebook' ? 'Facebook' : 'Google';
  providerLinkToken = res.providerLinkToken || '';
  resetLogin();
  showTab('signin');
  openEmailForm();
  const note = document.getElementById('provider-link-note');
  note.textContent = 'You already have a Mwakete account with ' + res.sentTo + '. ' +
    (res.hasPassword ? 'Sign in with its password' : 'Tap "Email me a sign-in link" and type the code from that email here') +
    ' once, and we will link ' + label + ' to it so it works next time.';
  note.hidden = false;
  if (res.email) document.getElementById('login-email').value = res.email;
  setLoginMode(res.hasPassword ? 'password' : 'link');
  document.getElementById(res.hasPassword ? 'login-password' : 'login-submit').focus();
};

/** A new Facebook account: signed in, but its email still needs confirming. */
window.onProviderNeedsEmail = function (res) {
  CustomerAuth.saveSession(res.token, res.customer);
  if (!res.verifyPendingToken) {
    // Facebook shared no email: the account page asks for one.
    window.location.href = 'customer-dashboard.html';
    return;
  }
  showTab('signin');
  openEmailForm();
  showLoginCode('verify', res.verifyPendingToken, res.sentTo, 'confirm your email', 60);
};
