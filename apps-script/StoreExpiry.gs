/*
 * STORE EXPIRY (owner decision, Dec 2026).
 *
 * A store that nobody at Mwakete has checked is shown "Not yet checked" and the
 * seller is told: call Mwakete within 21 days or the store is removed. This file
 * enforces that - gently and reversibly:
 *
 *   - The clock runs only while a store is UNTOUCHED: every one of the four
 *     checks (call/email/visit/messenger, STORE_CHECKS) is still blank. The
 *     first tick of ANY check stops the clock for good.
 *   - "21 days from launch": the deadline is max(CreatedAt, launch) + 21 days,
 *     where launch is the Script Property set once by installStoreExpiryTrigger.
 *     So existing stores get a fresh 21 days when the feature goes live and are
 *     never deleted on the first run.
 *   - Before the deadline the seller is emailed at ~7 days and ~1 day left.
 *   - At the deadline the store is SOFT-deleted: Status -> 'expired' (hidden
 *     from shoppers, data kept). An admin can restore it with extendExpiry or
 *     exemptExpiry (Admin.gs). Nothing is ever hard-deleted here.
 *
 * Only reachable from a daily time trigger, never from doGet/doPost.
 */

var STORE_EXPIRY_DAYS = 21;
var STORE_EXPIRY_LAUNCH_PROP = 'STORE_EXPIRY_LAUNCH';
// Owner-supplied contact shown in the warning emails.
var STORE_EXPIRY_PHONE = '73052765';
var STORE_EXPIRY_MESSENGER = 'm.me/moote.nakau';
var STORE_EXPIRY_EMAIL = 'admin@mwakete.com';

function expiryParseDate_(v) {
  if (!v) return null;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

/** The launch date, set once by installStoreExpiryTrigger. null = not armed. */
function storeExpiryLaunch() {
  try {
    return expiryParseDate_(PropertiesService.getScriptProperties().getProperty(STORE_EXPIRY_LAUNCH_PROP));
  } catch (e) { return null; }
}

/** True only while every check is still blank (the first tick stops the clock). */
function storeIsUntouched(owner) {
  return Object.keys(STORE_CHECKS).every(function (k) { return !storeCheckOf(owner[STORE_CHECKS[k]]); });
}

/**
 * When this store would be removed, or null when the feature isn't armed yet.
 * max(CreatedAt, launch) + 21 days, pushed out by any admin extension.
 */
function storeExpiryDeadline(owner) {
  var launch = storeExpiryLaunch();
  if (!launch) return null;
  var created = expiryParseDate_(owner.CreatedAt);
  var base = (created && created.getTime() > launch.getTime()) ? created : launch;
  var deadline = new Date(base.getTime() + STORE_EXPIRY_DAYS * 86400000);
  var ext = expiryParseDate_(owner.ExpiryExtendUntil);
  if (ext && ext.getTime() > deadline.getTime()) deadline = ext;
  return deadline;
}

/** What the dashboard and admin list show for one store. */
function storeExpiryState(owner) {
  var exempt = String(owner.ExpiryExempt) === 'true';
  var untouched = storeIsUntouched(owner);
  var deadline = storeExpiryDeadline(owner);
  var running = untouched && !exempt && !!deadline && String(owner.Status) === 'active';
  var daysLeft = deadline ? Math.ceil((deadline.getTime() - Date.now()) / 86400000) : null;
  return {
    deadline: deadline ? deadline.toISOString() : null,
    daysLeft: running ? daysLeft : null,
    running: running,
    exempt: exempt,
    extendUntil: owner.ExpiryExtendUntil ? String(owner.ExpiryExtendUntil) : '',
    expired: String(owner.Status) === 'expired'
  };
}

/** Warning / removal email to the seller. Best effort; silent on failure. */
function storeExpiryEmail(owner, kind, daysLeft) {
  var to = normalizeEmail(owner.Email);
  if (!to) return;
  var name = owner.StoreName || 'your store';
  var contact = 'call Mwakete on ' + STORE_EXPIRY_PHONE + ' (or message ' + STORE_EXPIRY_MESSENGER
    + ', or email ' + STORE_EXPIRY_EMAIL + ')';
  var subject, body;
  if (kind === 'expired') {
    subject = 'Your Mwakete store has been removed';
    body = 'Hi,\n\n"' + name + '" was not confirmed with Mwakete within ' + STORE_EXPIRY_DAYS
      + ' days, so it has been removed and is no longer shown to shoppers.\n\nIf this is a mistake, '
      + contact + ' and we can restore it.\n\n- Mwakete';
  } else {
    subject = (kind === 'final' ? 'Last day' : (daysLeft + ' days left')) + ' to confirm your Mwakete store';
    body = 'Hi,\n\nPlease ' + contact + ' to confirm "' + name + '" is a real business with real products.\n\n'
      + 'You have about ' + daysLeft + ' day(s) left. If we have not heard from you, the store will be '
      + 'removed and you would have to create a new one later.\n\n- Mwakete';
  }
  try { sendAppEmail(to, subject, body); } catch (e) { /* best effort */ }
}

/**
 * THE DAILY SWEEP. For each active, untouched, non-exempt store: warn at ~7 and
 * ~1 days left, soft-delete at the deadline. Idempotent (warn-once flags), and
 * it never touches a store that has any check, an exemption, or a non-active
 * status. Returns the number soft-deleted.
 */
function runStoreExpirySweep() {
  var launch = storeExpiryLaunch();
  if (!launch) { Logger.log('store expiry: no launch date set - skipping (run installStoreExpiryTrigger first)'); return 0; }
  ensureBadgeColumns();
  var sheet = getSheet('Owners');
  var owners = sheetToObjects(sheet);
  var now = Date.now();
  var expired = 0, warned = 0, changed = false;
  owners.forEach(function (o) {
    if (String(o.Status) !== 'active') return;      // only live stores
    if (isOwnerAdmin(o)) return;                     // never auto-delete an admin's own store
    if (String(o.ExpiryExempt) === 'true') return;  // admin-exempted
    if (!storeIsUntouched(o)) return;               // any check done = safe forever
    var deadline = storeExpiryDeadline(o);
    if (!deadline) return;
    var msLeft = deadline.getTime() - now;
    var daysLeft = Math.ceil(msLeft / 86400000);
    var row = findRowById(sheet, 'OwnerId', String(o.OwnerId));
    if (!row) return;
    if (msLeft <= 0) {
      updateRowFromObject(sheet, row.__row, { Status: 'expired', ExpiredAt: nowIso() });
      appendRowFromObject(getSheetCreating('TrustLog', TRUST_LOG_HEADERS), {
        At: nowIso(), OwnerId: o.OwnerId, StoreName: o.StoreName, Action: 'expired',
        Detail: 'auto: ' + STORE_EXPIRY_DAYS + ' days unchecked', By: 'system'
      });
      storeExpiryEmail(o, 'expired', 0);
      expired++; changed = true;
    } else if (daysLeft <= 1 && String(o.ExpiryWarn2Sent) !== 'true') {
      updateRowFromObject(sheet, row.__row, { ExpiryWarn2Sent: 'true' });
      storeExpiryEmail(o, 'final', daysLeft); warned++;
    } else if (daysLeft <= 7 && String(o.ExpiryWarn1Sent) !== 'true') {
      updateRowFromObject(sheet, row.__row, { ExpiryWarn1Sent: 'true' });
      storeExpiryEmail(o, 'warn', daysLeft); warned++;
    }
  });
  if (changed) {
    try { recomputeSellerBadges(); } catch (e) { /* badges are decoration */ }
  }
  Logger.log('store expiry sweep: ' + expired + ' expired, ' + warned + ' warned');
  return expired;
}

/**
 * Installs the daily sweep and stamps the launch date (once). Run from the
 * editor after deploy. Not reachable from the web app - an unauthenticated
 * endpoint must never create triggers. Running it twice leaves one trigger.
 */
function installStoreExpiryTrigger() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty(STORE_EXPIRY_LAUNCH_PROP)) {
    props.setProperty(STORE_EXPIRY_LAUNCH_PROP, nowIso());
  }
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runStoreExpirySweep') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runStoreExpirySweep').timeBased().everyDays(1).atHour(3).create();
  ensureBadgeColumns();
  Logger.log('Store expiry sweep scheduled daily ~3am. Launch date: ' + props.getProperty(STORE_EXPIRY_LAUNCH_PROP));
}
