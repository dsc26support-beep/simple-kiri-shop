/**
 * Clean-up (owner request, 26 Dec 2026): erase every store and everything
 * shoppers, sellers and drivers have put on mwakete.com, and start again with
 * an empty marketplace.
 *
 * ERASES RECORDS. Run from the Apps Script editor only (choose the function,
 * press Run), in this order. Nothing here is reachable from the website.
 *
 *   cleanUpStep1_Preview()       erases nothing. Writes a "CleanUp" tab in the
 *                                spreadsheet: every store by name, and how many
 *                                rows each tab would lose.
 *   cleanUpStep2_Erase()         needs the words shown in that tab typed into
 *                                its yellow cell. Copies the whole spreadsheet
 *                                first, checks the copy, then erases. If Apps
 *                                Script stops it, run it again: it carries on.
 *   cleanUpStep3_DeletePhotos()  later, when sure: the photos and documents of
 *                                the erased records, read from the backup copy.
 *
 * Kept: the admin's own store account (ADMIN_EMAILS), the settings tabs below, every
 * tab with its headings, Script Properties, the site and this backend. A tab
 * this file does not know is left alone and named in the preview.
 *
 * Undo of step 2: spreadsheet > File > Version history. Tills have to be
 * linked again even then, because their keys are removed. Step 3: Drive files
 * stay in the bin for 30 days, Cloudinary photos are gone at once.
 */
var CLEANUP_TAB = 'CleanUp';
var CLEANUP_STATE = 'CLEANUP_STATE';
var CLEANUP_PREVIEW_HOURS = 24;    // an older preview has to be made again
var CLEANUP_SECONDS = 270;         // stop before Apps Script's 6-minute limit
var CLEANUP_CONFIRM_CELL = [4, 2]; // row, column in the CleanUp tab

/** Settings, not content. */
var CLEANUP_KEEP_TABS = ['BadgeConfig', 'Categories', 'GeoPlaces', 'TxConfig'];

/** Erased, in this order: who can sign in and the stores first, so nothing new is sold meanwhile. */
var CLEANUP_ERASE_TABS = [
  'Sessions', 'CustomerSessions', 'TwoFACodes', 'CustomerCodes', 'Owners', 'Products', 'Variants',
  // orders, bookings and their papers
  'Orders', 'OrdersArchive', 'Bookings', 'AbandonedCarts', 'Invoices',
  'TxState', 'TxEvents', 'TxEvidence', 'TxRecords', 'TxDisputes',
  // shoppers
  'Customers', 'ProviderIdentities', 'Reviews', 'StoreFollows', 'StoreLikes', 'StoreMarketingConsents',
  'MarketingPreferences', 'Notifications', 'PushSubscriptions', 'ProductWatch',
  // messages
  'Conversations', 'Messages',
  // stock and connected tills
  'StockMovements', 'Locations', 'LocationStock', 'StockTransfers', 'Suppliers',
  'InventoryConnections', 'SyncJobs', 'SyncConflicts',
  'IntegrationMappings', 'IntegrationEvents', 'IntegrationOutbox', 'ExternalSales',
  // drivers
  'Drivers', 'DeliveryJobs', 'DeliveryMessages', 'DriverLedger',
  // what sellers and Mwakete promoted
  'Featured', 'FeaturePurchases', 'HeaderAds', 'SellerBadges', 'Campaigns', 'CampaignEvents', 'EngagementCampaigns',
  'SellerCampaigns', 'SellerCampaignHistory', 'CampaignPayments', 'CampaignLedger',
  // sellers' contacts and SMS
  'Contacts', 'ContactGroups', 'ContactGroupMembers', 'ContactCategories', 'ContactConsentLog',
  'SmsTemplates', 'SmsSuppression', 'SmsCampaigns', 'SmsMessages', 'SmsDevices', 'SmsPairCodes', 'SmsSims',
  'SmsStoreSettings', 'SmsApiKeys',
  // reviews of listings, and logs that name people
  'Product_Review_Queue', 'Audit_Log', 'TrustLog', 'AuthEvents', 'CesnAudit'
];

/** The Drive folders this backend makes for uploads. Step 3 bins nothing outside them. */
var CLEANUP_FOLDER_PROPS = ['IMAGE_FOLDER_ID', 'CHAT_IMAGE_FOLDER_ID', 'ID_LICENSE_FOLDER_ID',
  'DRIVER_DOCS_FOLDER_ID', 'FEATURE_SCREENSHOT_FOLDER_ID', 'TX_EVIDENCE_FOLDER_ID'];

/** The admin's login is an Owners row (Admin.gs). */
function cleanUpKeepsOwner_(o) { return isOwnerAdmin(o) || isAdminNamedStore(o); }

/** The rows of a tab that hold something: [{ __row, ...fields }]. */
function cleanUpRows_(sheet) {
  return sheetToObjects(sheet).filter(function (r) {
    return Object.keys(r).some(function (k) { return k !== '__row' && r[k] !== '' && r[k] !== null; });
  });
}

function cleanUpState_() {
  return parseJsonSafe(PropertiesService.getScriptProperties().getProperty(CLEANUP_STATE), null) || {};
}
function cleanUpSave_(state) {
  PropertiesService.getScriptProperties().setProperty(CLEANUP_STATE, JSON.stringify(state));
}

/** What there is now. `print` changes when a store, product, order, booking or customer is added or removed. */
function cleanUpLook_() {
  var ss = SpreadsheetApp.getActive();
  var look = { counts: {}, erase: 0, unknown: [], keepOwners: [], stores: [] };
  var rows = {};
  ss.getSheets().forEach(function (sheet) {
    var name = sheet.getName();
    if (name === CLEANUP_TAB) return;
    if (CLEANUP_ERASE_TABS.indexOf(name) === -1) {
      if (CLEANUP_KEEP_TABS.indexOf(name) === -1) look.unknown.push(name);
      return;
    }
    var all = cleanUpRows_(sheet);
    if (['Owners', 'Products', 'Orders', 'Bookings', 'Customers'].indexOf(name) !== -1) rows[name] = all;
    look.counts[name] = all.length;
  });
  if (!rows.Owners) throw new Error('This spreadsheet has no Owners tab - nothing done.');
  look.keepOwners = rows.Owners.filter(cleanUpKeepsOwner_);
  if (!look.keepOwners.some(isOwnerAdmin)) {
    throw new Error('No admin account was found (Script Property ADMIN_EMAILS must be the email of a store account). ' +
      'Erasing now would lock you out, so nothing was done.');
  }
  look.counts.Owners -= look.keepOwners.length;
  Object.keys(look.counts).forEach(function (n) { look.erase += look.counts[n]; });

  look.stores = rows.Owners.filter(function (o) { return !cleanUpKeepsOwner_(o); }).map(function (o) {
    var mine = function (r) { return String(r.OwnerId || '') === String(o.OwnerId) || (r.StoreSlug && String(r.StoreSlug) === String(o.StoreSlug)); };
    var orders = (rows.Orders || []).filter(mine);
    return {
      id: String(o.OwnerId), name: String(o.StoreName || '(no name)'), slug: String(o.StoreSlug || ''), status: String(o.Status || ''),
      since: o.CreatedAt instanceof Date ? o.CreatedAt.toISOString().slice(0, 10) : String(o.CreatedAt || '').slice(0, 10),
      products: (rows.Products || []).filter(mine).length, orders: orders.length,
      paid: orders.filter(function (r) { return ['Paid', 'Fulfilled'].indexOf(String(r.Status)) !== -1; }).length
    };
  });
  var ids = [];
  [['Owners', 'OwnerId'], ['Products', 'ProductId'], ['Orders', 'OrderId'], ['Bookings', 'BookingId'], ['Customers', 'CustomerId']].forEach(function (t) {
    ids.push(t[0] + ':' + (rows[t[0]] || []).map(function (r) { return String(r[t[1]]); }).sort().join(','));
  });
  look.print = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, ids.join('|')));
  look.phrase = 'ERASE ' + look.stores.length + (look.stores.length === 1 ? ' STORE' : ' STORES');
  return look;
}

/** STEP 1. Erases nothing: writes the CleanUp tab and the same text in the log. */
function cleanUpStep1_Preview() {
  if (cleanUpState_().phase === 'erasing') {
    throw new Error('Step 2 has started and is not finished. Run cleanUpStep2_Erase again.');
  }
  var look = cleanUpLook_();
  var line = function (a, b, c, d, e, f) { return [a, b, c, d, e, f].map(function (v) { return v === undefined ? '' : sanitizeForSheetCell(v); }); };
  var out = [
    line('Mwakete clean-up: preview. Nothing has been erased.'),
    line('Made', nowIso(), 'Good for ' + CLEANUP_PREVIEW_HOURS + ' hours'),
    line('Read the list below first. If a store or an order is real, stop here.'),
    line('To go on, type  ' + look.phrase + '  in the yellow cell, then run cleanUpStep2_Erase', ''),
    line(''),
    line('STORES THAT WILL BE ERASED', 'Address', 'Status', 'Since', 'Products', 'Orders (paid)')
  ];
  look.stores.forEach(function (s) {
    out.push(line(s.name, s.slug, s.status, s.since, s.products, s.orders + ' (' + s.paid + ')'));
  });
  out.push(line(''), line('KEPT: ADMIN ACCOUNT'));
  look.keepOwners.forEach(function (o) { out.push(line(String(o.StoreName || ''), String(o.StoreSlug || ''))); });
  out.push(line(''), line('ROWS THAT WILL BE ERASED', look.erase));
  CLEANUP_ERASE_TABS.forEach(function (n) { if (look.counts[n]) out.push(line(n, look.counts[n])); });
  out.push(line(''), line('KEPT: SETTINGS', CLEANUP_KEEP_TABS.join(', ')));
  out.push(line('LEFT ALONE: TABS THIS TOOL DOES NOT KNOW', look.unknown.join(', ') || 'none'));

  var ss = SpreadsheetApp.getActive();
  var tab = ss.getSheetByName(CLEANUP_TAB) || ss.insertSheet(CLEANUP_TAB);
  if (tab.getLastRow()) tab.getRange(1, 1, tab.getLastRow(), Math.max(6, tab.getLastColumn())).clearContent();
  tab.getRange(1, 1, out.length, 6).setValues(out);
  try { tab.getRange(CLEANUP_CONFIRM_CELL[0], CLEANUP_CONFIRM_CELL[1]).setBackground('#fff2a8'); } catch (e) { /* only a colour */ }

  cleanUpSave_({ phase: 'previewed', at: Date.now(), print: look.print, phrase: look.phrase });
  var msg = out.map(function (r) { return r.filter(function (v) { return v !== ''; }).join('  |  '); }).join('\n');
  Logger.log(msg);
  return msg;
}

/** Copies the spreadsheet and counts every tab of the copy. Throws, with nothing erased, if anything differs. */
function cleanUpBackup_() {
  var ss = SpreadsheetApp.getActive();
  var name = 'Mwakete data - backup before clean-up ' + nowIso().slice(0, 16).replace('T', ' ');
  var id = DriveApp.getFileById(ss.getId()).makeCopy(name).getId();
  var copy = SpreadsheetApp.openById(id);
  ss.getSheets().forEach(function (sheet) {
    var twin = copy.getSheetByName(sheet.getName());
    if (!twin || cleanUpRows_(twin).length !== cleanUpRows_(sheet).length) {
      throw new Error('The backup copy is not complete (tab ' + sheet.getName() + '). Nothing was erased. Run cleanUpStep2_Erase again.');
    }
  });
  return { id: id, name: name };
}

/** STEP 2. Backup, then erase. */
function cleanUpStep2_Erase() {
  var started = Date.now();
  var ss = SpreadsheetApp.getActive();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);   // no order or sign-up is written while this runs
  try {
    var state = cleanUpState_();
    if (state.phase !== 'erasing') {
      if (state.phase !== 'previewed') throw new Error('Run cleanUpStep1_Preview first. Nothing was erased.');
      if (Date.now() - state.at > CLEANUP_PREVIEW_HOURS * 3600000) throw new Error('The preview is too old. Run cleanUpStep1_Preview again. Nothing was erased.');
      var tab = ss.getSheetByName(CLEANUP_TAB);
      var typed = tab ? String(tab.getRange(CLEANUP_CONFIRM_CELL[0], CLEANUP_CONFIRM_CELL[1]).getValue()).trim() : '';
      if (typed !== state.phrase) throw new Error('Type  ' + state.phrase + '  in the yellow cell of the CleanUp tab first. Nothing was erased.');
      if (cleanUpLook_().print !== state.print) {
        throw new Error('A store, product, order or customer was added or removed since the preview. Run cleanUpStep1_Preview again and read the list. Nothing was erased.');
      }
      var backup = cleanUpBackup_();
      state = { phase: 'erasing', at: Date.now(), backupId: backup.id, backupName: backup.name, slugs: [] };
      cleanUpSave_(state);
    }

    // The tills' keys live outside the spreadsheet (IntegrationHub.gs).
    var links = ss.getSheetByName('InventoryConnections');
    if (links) cleanUpRows_(links).forEach(function (r) {
      if (r.ConnectionId) PropertiesService.getScriptProperties().deleteProperty(hubSecretKey(r.ConnectionId));
    });
    var gone = [];
    for (var i = 0; i < CLEANUP_ERASE_TABS.length; i++) {
      if ((Date.now() - started) / 1000 > CLEANUP_SECONDS) {
        throw new Error('Stopped before the time limit. Run cleanUpStep2_Erase again: it carries on.');
      }
      var sheet = ss.getSheetByName(CLEANUP_ERASE_TABS[i]);
      if (!sheet) continue;
      if (CLEANUP_ERASE_TABS[i] === 'Owners') gone = cleanUpOwners_(sheet);
      else if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clearContent();
    }
    state.phase = 'erased';
    state.at = Date.now();
    state.next = 0;
    cleanUpSave_(state);
  } finally {
    lock.releaseLock();
  }

  // The public pages are cached for some minutes; show the empty shop now.
  try {
    var keys = ['site_stats_v1', storeListCacheKey(), topStoresCacheKey(), topProductsCacheKey()];
    gone.forEach(function (slug) { keys = keys.concat(storeCacheKeys(slug)); });
    invalidateCache(keys);
    warmPublicCaches();
  } catch (e) { Logger.log('Caches not refreshed (they expire by themselves): ' + e); }

  var msg = 'Done. Every store and record is erased; your admin account and the settings are kept.\n' +
    'Backup: "' + state.backupName + '" in your Google Drive. It holds personal details, so do not share it.\n' +
    'Create your Mwakete account again on mwakete.com with the admin email, then open the seller portal. Photos are still stored: run cleanUpStep3_DeletePhotos when you are sure.';
  Logger.log(msg);
  return msg;
}

/**
 * Deletes every Owners row but the admin's. Returns the addresses that are gone.
 * The admin signs in with a Mwakete account, and those are erased too: the
 * admin's row lets go of the old one (CustomerId), or a new account with the
 * same email would find no store and nobody could get in (actionOwnerFromCustomer).
 * No other cell of that row is touched.
 */
function cleanUpOwners_(sheet) {
  var slugs = [];
  cleanUpRows_(sheet).filter(function (o) { return !cleanUpKeepsOwner_(o); }).reverse().forEach(function (o) {
    slugs.push(String(o.StoreSlug || ''));
    sheet.deleteRow(o.__row);   // from the bottom up, so the numbers above stay right
  });
  var link = getHeaders(sheet).indexOf('CustomerId') + 1;
  if (link) cleanUpRows_(sheet).forEach(function (o) { if (o.CustomerId) sheet.getRange(o.__row, link).setValue(''); });
  return slugs.filter(String);
}

/** The stored files a tab's rows point to: ...FileId columns, fileId inside ...Json columns, payment screenshots. */
function cleanUpFileIds_(name, rows) {
  var ids = [];
  var dig = function (v) {
    if (Array.isArray(v)) v.forEach(dig);
    else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) {
      if (k === 'fileId') ids.push(String(v[k] || '')); else dig(v[k]);
    });
  };
  rows.forEach(function (r) {
    Object.keys(r).forEach(function (h) {
      var v = String(r[h] || '');
      if (!v) return;
      if (/FileIds?\d*$/.test(h)) ids = ids.concat(v.split(','));
      else if (h === 'ImagesJson') dig(parseJsonSafe(v, null));
      else if (h === 'ScreenshotUrl') { var m = v.match(/(?:\/d\/|[?&]id=)([A-Za-z0-9_-]{20,})/); if (m) ids.push(m[1]); }
    });
  });
  return ids.map(function (s) { return s.trim(); }).filter(String);
}

/** STEP 3. Deletes the photos and documents of the erased records, listed from the backup copy. */
function cleanUpStep3_DeletePhotos() {
  var started = Date.now();
  var state = cleanUpState_();
  if (state.phase !== 'erased') throw new Error('Run steps 1 and 2 first. No photo was deleted.');
  var props = PropertiesService.getScriptProperties();
  var folders = CLEANUP_FOLDER_PROPS.map(function (k) { return props.getProperty(k); }).filter(String);
  var backup = SpreadsheetApp.openById(state.backupId);
  var ids = [], seen = {};
  // Still used: the admin's own pictures, and whatever has been added since.
  CLEANUP_ERASE_TABS.forEach(function (name) {
    var now = SpreadsheetApp.getActive().getSheetByName(name);
    if (now) cleanUpFileIds_(name, cleanUpRows_(now)).forEach(function (id) { seen[id] = true; });
  });
  CLEANUP_ERASE_TABS.forEach(function (name) {
    var tab = backup.getSheetByName(name);
    if (tab) cleanUpFileIds_(name, cleanUpRows_(tab)).forEach(function (id) {
      if (!seen[id]) { seen[id] = true; ids.push(id); }
    });
  });

  var i = Number(state.next) || 0;
  for (; i < ids.length && (Date.now() - started) / 1000 < CLEANUP_SECONDS; i++) {
    if (ids[i].indexOf('cld:') === 0 || cleanUpIsUpload_(ids[i], folders)) deleteStoredImage(ids[i]);
    if (i % 20 === 19) { state.next = i + 1; cleanUpSave_(state); }
  }
  state.next = i;
  cleanUpSave_(state);
  var msg = i < ids.length
    ? 'Handled ' + i + ' of ' + ids.length + ' photos and documents. Run cleanUpStep3_DeletePhotos again for the rest.'
    : 'Done: ' + ids.length + ' photos and documents handled. Files in Google Drive stay in the bin for 30 days.';
  Logger.log(msg);
  return msg;
}

/** True when a Drive file lies in one of Mwakete's own upload folders. */
function cleanUpIsUpload_(fileId, folders) {
  try {
    var parents = DriveApp.getFileById(fileId).getParents();
    while (parents.hasNext()) if (folders.indexOf(parents.next().getId()) !== -1) return true;
  } catch (e) { /* already gone */ }
  return false;
}
