/**
 * Web app entry points. Deploy: Deploy > New deployment > Web app,
 * Execute as "Me", Access "Anyone". See README.md for full setup steps.
 *
 * GET is used for simple public reads, POST for everything else (mutating
 * actions and anything carrying an auth token). Both avoid CORS preflights
 * by never using a custom Authorization header - the token travels inside
 * the JSON body instead.
 */

var PUBLIC_POST_ACTIONS = [
  'registerOwner', 'loginOwner', 'ownerFromCustomer', 'createOrder', 'createBookingRequest',
  // Mwakete SMS app (SmsDevices.gs): the one-time pairing code, then the
  // phone's own id + secret, are the credential. smsOptOut is the public
  // "stop messaging me" page; geoPlaces the public island/village list.
  'smsPairDevice', 'smsDeviceSync', 'smsDeviceRotate', 'smsOptOut', 'geoPlaces',
  'verifyLoginCode', 'saveAbandonedCart', 'recordProductViews', 'recordStoreVisit',
  // Chat: these three serve BOTH sides of a conversation (anonymous customer
  // or a vendor with a token) from one action each, so they can't sit only
  // in PROTECTED_POST_ACTIONS - they do their own optional auth internally
  // via resolveChatRequest() in Chat.gs. See that file for why.
  'sendMessage', 'getConversation', 'markAsRead', 'sendChatImage', 'setTyping',
  // Customer accounts (passwordless email code) - all public; getProfile/logout
  // validate their own customer token internally via requireCustomerAuth.
  'registerCustomer', 'verifyCustomerEmail', 'loginCustomer', 'verifyCustomerLogin',
  'getCustomerProfile', 'logoutCustomer', 'getCustomerStore',
  // Google Sign-In, customers only. Public because it IS the sign-in: it
  // validates the Google ID token itself (CustomerOAuth.gs) before issuing a
  // session, and refuses everything when GOOGLE_CLIENT_ID is unset.
  'googleSignIn',
  // Firebase ID-token bridge for the POS account funnel. Public
  // because it IS the verification: validates the token itself (FirebaseAuth.gs)
  // and refuses everything when FIREBASE_PROJECT_ID/FIREBASE_API_KEY are unset.
  // See docs/pos-marketplace-funnel.md.
  'firebaseSignIn',
  // Passwords, links and Facebook (owner decisions, Oct 2026). Each checks its
  // own code / link / token / session inside (Customers.gs, FacebookAuth.gs,
  // CustomerIdentities.gs); the replies never say whether an address has an account.
  'customerPasswordLogin', 'resendCustomerCode', 'requestCustomerPasswordReset', 'resetCustomerPassword',
  'checkCustomerLink', 'requestCustomerEmailVerification', 'logoutAllCustomerSessions',
  'facebookSignIn', 'unlinkProvider', 'getSellerApplication',
  'listCustomerOrders', 'listCustomerBookings', 'updateCustomerProfile',
  'getCustomerInbox',
  // The signed-in customer's own chats, for a phone opened from a reply
  // email (Chat.gs) - checks the customer session inside.
  'claimCustomerChats',
  // Marketing (Marketing.gs): the customer's own opt-in (customer token
  // checked inside), the one-tap unsubscribe (random per-customer token), and
  // an email-link click (counted only for a real, sent email).
  'getMarketingPreference', 'setMarketingPreference', 'unsubscribeMarketing', 'recordMarketingClick',
  // Customer engagement (Engagement.gs): follow/like/consent/notifications each
  // check the customer session inside (identity from the token only, never the
  // body). getStoreEngagement is public with an OPTIONAL token - counts for
  // everyone, personal state only when signed in.
  'followStore', 'unfollowStore', 'likeStore', 'unlikeStore', 'getStoreEngagement',
  'setStoreMarketingConsent', 'getFavouriteStores', 'setStoreNotifyPreference',
  'getNotifications', 'markNotificationRead',
  // Web Push device registration (Push.gs): customer token checked inside.
  'registerPushSubscription', 'unregisterPushSubscription',
  // Customer-managed orders/bookings. Public in the same sense as the rest of
  // this block: each one calls requireCustomerAuth on body.token internally
  // (via findOwnRow in Customers.gs) and refuses any row that is not the
  // authenticated customer's own.
  'updateCustomerOrder', 'updateCustomerBooking',
  'setCustomerOrderArchived', 'setCustomerBookingArchived',
  // Reviews: submitReview does its own customer auth internally (a review
  // requires a signed-in customer), same pattern as the account actions above.
  'submitReview',
  // Order rooms (Transactions.gs). Each serves the buyer (customer session),
  // the seller (owner session) or an admin from one action, so like chat they
  // do their own auth: resolveTxActor checks the session named by body.side,
  // then every action re-checks access to the order itself.
  'getTxRoom', 'sendTxMessage', 'uploadTxEvidence', 'getTxEvidence', 'txSetEvidenceCategory',
  'txSubmitPayment', 'txVerifyPayment', 'txChecklist', 'txMarkReady', 'txDispatch', 'txMarkDelivered', 'txHandover',
  'txConfirmReceipt', 'txOpenDispute', 'txRespondDispute', 'txCancel', 'txRecordRefund', 'txConfirmRefund',
  'adminTxDispute', 'adminTxException', 'adminTxCorrectReceipt', 'adminTxComplete', 'adminTxHold', 'adminTxNote', 'adminTxRedactEvidence',
  // Drivers and delivery jobs (Deliveries.gs). Driver actions check the
  // customer session and the approved driver record inside; the tx* ones go
  // through the order room's own checks (runTxWrite).
  'driverApply', 'getDriverHome', 'driverSetAvailable', 'driverAcceptJob', 'driverUpdateJob', 'driverUploadProof', 'driverShareLocation',
  'txRequestDriver', 'txCancelDriverJob', 'txMarkDriverPaid',
  // The signed push API for POS systems (IntegrationHub.gs). No owner session: it verifies an HMAC signature, a timestamp window and replays itself.
  'posPush',
  // Store name and logo kept in step with the POS (StoreBrandSync.gs). Same signed-connection proof as posPush; no seller session.
  'posBrandSync',
  // One stock count for the store and every POS till (PosStockSync.gs). Same signed-connection proof.
  'posStockSync',
  // Swaps a one-time code from the seller for a till's own key (PosPairing.gs). The code is the proof; guesses are limited inside.
  'pairPosTill',
  // The store's open orders for a till the seller chose (PosOpenOrders.gs). The till's own key signs it; off for every till at first.
  'posOpenOrders',
  // Only how many orders and unread chats wait (PosOpenOrders.gs). Signed by the till's own key.
  'posWaiting',
  // Job chat and fee agreement (Deliveries.gs, driver wallet phase 2). Off unless the wallet covers the driver.
  'txJobMessage', 'txProposeFee', 'txAgreeFee', 'driverJobMessage', 'driverProposeFee', 'driverAgreeFee',
  // The seller's payment to Mwakete for a wallet job (phase 3). The admin steps are in the admin list below.
  'txSubmitJobPayment',
  // The driver's wallet (phase 4): where to be paid, and asking to be paid.
  'driverSetPayoutDetails', 'driverClaimPayout'
];
var PROTECTED_POST_ACTIONS = [
  'logoutOwner', 'getOwnerProfile', 'updateOwnerProfile', 'listOwnerProducts',
  'createProduct', 'updateProduct', 'deleteProduct', 'uploadProductImage', 'uploadStoreLogo', 'uploadStoreCover',
  'uploadOwnerIdLicense',
  'listOwnerOrders', 'updateOrderStatus', 'setStoreStatus',
  'listOwnerBookings', 'updateBookingStatus', 'addOwnBooking',
  'enable2FARequest', 'confirm2FASetup', 'disable2FA',
  'getVendorConversations', 'deleteConversation', 'archiveConversation', 'getUnreadCount',
  'listFeatured', 'addFeatured', 'removeFeatured',
  'listSellerBadges', 'setSellerBadgeOverride', 'setBadgeConfig', 'recomputeBadges',
  'listWholesalers', 'setWholesaleVerified', 'listStoreTrust', 'setStoreTrust',
  'startFeaturePurchase', 'listMyFeaturePurchases', 'submitFeaturePayment',
  'listFeaturePurchases', 'setFeaturePurchaseStatus', 'setFeatureBankMatched', 'adminSearch', 'adminStoreAnalytics',
  'getInventory', 'receiveStock', 'adjustStock', 'updateStockSettings', 'listStockMovements',
  'listInventoryConnections', 'saveInventoryConnection', 'deleteInventoryConnection', 'previewInventoryImport',
  'applyInventoryImport', 'listSyncJobs', 'exportInventoryRows',
  'testSheetConnection', 'syncNow', 'listSyncConflicts', 'resolveSyncConflict',
  'listLocations', 'saveLocation', 'archiveLocation', 'transferStock', 'listSuppliers', 'saveSupplier', 'archiveSupplier', 'inventoryReport',
  'adminInventoryOverview',
  // POS & Integrations on or off for one store (IntegrationHub.gs) - isOwnerAdmin-gated inside.
  'adminListPosStores', 'adminSetPosStore',
  // Retailer / wholesaler / counter (Admin.gs) - isOwnerAdmin-gated inside.
  'adminSetStoreType',
  // Seller customer-engagement audiences (Engagement.gs) - owner session, this
  // store only; never exposes device/push data.
  'getStoreEngagementAudiences',
  // Seller engagement campaigns (SellerEngagement.gs, CESN Stage 7).
  'createEngagementCampaign', 'updateEngagementCampaign', 'previewEngagementCampaign',
  'listEngagementCampaigns', 'sendEngagementCampaign', 'setEngagementCampaignStatus',
  // CESN admin controls (CesnAdmin.gs, CESN Stage 8) - isOwnerAdmin-gated inside.
  'getCesnAdmin', 'setCesnConfig',
  // POS & Integration Hub (IntegrationHub.gs, IntegrationOutbox.gs, Pos.gs). All need the owner session; off unless POS_HUB = on.
  'posHubStatus', 'createPosConnection', 'rotatePosSecret', 'updatePosConnection', 'setPosConnectionState', 'testPosWebhook',
  'listIntegrationMappings', 'saveIntegrationMapping', 'retireIntegrationMapping', 'listIntegrationEvents', 'resolveIntegrationEvent', 'listExternalSales',
  'listIntegrationOutbox', 'retryIntegrationOutbox', 'sendIntegrationOutboxNow',
  // The same stock round for a till signed in to the store account (PosStockSync.gs). Needs the owner session, and both switches (hubOffFor).
  'posStockSyncOwner',
  // How many orders and unread chats wait, for such a till (PosOpenOrders.gs).
  'posWaitingOwner',
  // Linking tills with a one-time code (PosPairing.gs).
  'createPosTillCode', 'listPosTills', 'removePosTill', 'setPosTillOrders',
  // Marketing engine - every one checks isOwnerAdmin inside (Marketing.gs).
  'getMarketingOverview', 'createMarketingCampaign', 'setMarketingCampaignStatus', 'setMarketingPaused',
  'getInvoiceSettings', 'saveInvoiceSettings', 'previewInvoiceDesign', 'sendInvoice', 'listOrderDocuments', 'getCampaignStudio', 'setStoreBrandColor', 'getStoreLogoData', 'saveCampaignDraft', 'startCampaignPayment', 'submitCampaignPayment', 'campaignAction',
  'extendCampaign', 'getCampaignDetail', 'estimateCampaignReach', 'previewSellerCampaign',
  'adminListCampaigns', 'adminGetCampaign', 'adminDecideCampaignPayment', 'adminReviewCampaign', 'adminCampaignAction', 'adminRecordCampaignRefund',
  'previewMarketingCampaign', 'getMarketingStats', 'runMarketingGeneration',
  // Listing checks + review queue (ListingReview.gs). requestCategory and
  // listMyReviewCases are the seller's own; the rest check isOwnerAdmin inside.
  'requestCategory', 'listMyReviewCases',
  'listReviewCases', 'getReviewCase', 'reviewCaseAction', 'adminListCategories', 'adminSaveCategory', 'listAuditLog',
  // Per-variant photo galleries (ProductVariants.gs) - owner of the product only.
  'uploadVariantImage', 'setVariantImages',
  // Product photo gallery (Images.gs) - owner of the product only.
  'uploadProductPhoto', 'setProductPhotos',
  // Likely-duplicate check while writing a listing (ProductDetails.gs) - own products only.
  'findSimilarProducts',
  // Header adverts (HeaderAds.gs) - every one checks isOwnerAdmin inside.
  'adminListHeaderAds', 'adminSaveHeaderAd', 'adminReorderHeaderAds', 'adminDeleteHeaderAd',
  // Order rooms admin lists and settings (Transactions.gs) - isOwnerAdmin inside.
  'adminListTxDisputes', 'adminGetTxConfig', 'adminSaveTxConfig',
  // Dashboard summaries (Dashboards.gs) - read-only, the session's own rows.
  'getSellerDashboard', 'getAdminOverview',
  // Deliveries admin (Deliveries.gs) - isOwnerAdmin inside.
  'adminListDeliveries', 'adminSetDriverStatus', 'adminConfirmJobPayment', 'adminRejectJobPayment', 'adminMarkJobRefunded',
  'adminListPayouts', 'adminMarkPayoutPaid', 'adminReversePayout', 'adminAdjustDriverWallet', 'adminResolveJobPayment',
  // Seller applications (SellerApplications.gs) - isOwnerAdmin inside.
  'adminListSellerApplications', 'adminReviewSellerApplication',
  // Close or reopen a shopper's account (ShopperAdmin.gs) - isOwnerAdmin inside.
  'adminFindShoppers', 'adminSetShopperClosed',
  // Driver documents (DriverOnboarding.gs) - isOwnerAdmin inside.
  'adminDriverDocs'
];

// Chat send abuse guard: burst cap catches a stuck retry loop, sustained cap
// catches a script deliberately flooding a vendor's inbox/Drive storage.
// Both are anonymous-safe (see chatRateLimitIdentity) - not full abuse
// resistance (no IP is available to key on, and a customerToken can be
// reset by clearing localStorage), just a backstop against naive flooding.
var CHAT_RATE_LIMIT_ACTIONS = ['sendMessage', 'sendChatImage'];
var CHAT_BURST_MAX = 5;
var CHAT_BURST_WINDOW_SECONDS = 10;
var CHAT_SUSTAINED_MAX = 30;
var CHAT_SUSTAINED_WINDOW_SECONDS = 60;

// Build stamp reported by the public 'getVersion' action. Apps Script serves a
// frozen snapshot of the last SAVED files, so an editor that looks up to date
// tells you nothing about what the /exec URL is actually running. Hitting
// /exec?action=getVersion answers that in one click. Bump this whenever the
// apps-script/ files change, then confirm the live URL echoes the new value
// after redeploying (see README.md).
var APP_VERSION = 'sellerpages1-2027-01-01';

/**
 * Identity for chat rate limiting: a vendor calling with a session token is
 * keyed on that raw token; an anonymous customer is keyed on their
 * customerToken. Returns null if neither is present (including body itself
 * being missing), so a malformed request falls through to the action's own
 * validation (resolveChatRequest in Chat.gs) to produce the real error
 * instead of a misleading rate-limit one.
 */
function chatRateLimitIdentity(body) {
  if (!body) return null;
  if (body.token) return 'token:' + body.token;
  if (body.customerToken) return 'cust:' + body.customerToken;
  return null;
}

/**
 * Two-tier rate gate for the chat-sending actions, run in doPost BEFORE the
 * action dispatch - the closest thing to middleware this router has (same
 * spot PROTECTED_POST_ACTIONS' requireAuth gate already runs centrally).
 * Returns a fail() object (rateLimited:true) if either cap trips, or null
 * to let the request through - the action handlers stay unaware rate
 * limiting exists.
 */
function checkChatRateLimit(action, body) {
  if (CHAT_RATE_LIMIT_ACTIONS.indexOf(action) === -1) return null;
  var identity = chatRateLimitIdentity(body);
  if (!identity) return null;

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var burstHit = rateLimitHit('ratelimit:chat:burst:' + identity, CHAT_BURST_MAX, CHAT_BURST_WINDOW_SECONDS);
    var sustainedHit = rateLimitHit('ratelimit:chat:sustained:' + identity, CHAT_SUSTAINED_MAX, CHAT_SUSTAINED_WINDOW_SECONDS);
    if (burstHit || sustainedHit) {
      var out = fail('You are sending messages too fast - please wait a moment and try again.');
      out.rateLimited = true;
      return out;
    }
    return null;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Sheet tabs this app's newer features depend on, with the exact header row
 * each one needs. Db.gs addresses columns purely by header NAME and does so
 * silently - appendRowFromObject drops a field whose header is absent and
 * sheetToObjects reads it back as undefined - so a single mistyped header
 * surfaces much later as a confusing runtime error (a mistyped Purpose here
 * makes a valid signup code report "invalid or has expired"). checkSetup
 * turns that class of misconfiguration into a direct answer.
 */
var REQUIRED_TABS = {
  Customers: ['CustomerId', 'Name', 'Email', 'Phone', 'EmailVerified', 'CreatedAt', 'UpdatedAt'],
  CustomerSessions: ['Token', 'CustomerId', 'CreatedAt', 'ExpiresAt'],
  CustomerCodes: ['Token', 'Email', 'Code', 'Purpose', 'Name', 'Phone', 'CreatedAt', 'ExpiresAt', 'Attempts'],
  Featured: ['FeaturedId', 'Type', 'RefId', 'SortOrder', 'CreatedAt'],
  Reviews: ['ReviewId', 'ProductId', 'OwnerId', 'StoreSlug', 'CustomerId', 'CustomerName',
            'Rating', 'Comment', 'VerifiedPurchase', 'Status', 'CreatedAt', 'UpdatedAt'],
  // Both are derived or configuration - nothing but recomputeSellerBadges and
  // the admin page writes to them - so setupSheets repairing a header row here
  // can never touch a transaction the way it must never touch Orders.
  SellerBadges: ['OwnerId', 'Badges', 'Score', 'MetricsJson', 'ReasonJson', 'UpdatedAt'],
  BadgeConfig: ['Key', 'Value', 'UpdatedAt'],
  // Marketing engine (Marketing.gs, MarketingEngine.gs). New tabs only -
  // nothing existing changes. SourceKey makes automatic campaigns one per
  // period; Attempts drives the retry limit; UnsubscribeToken is the one-tap
  // unsubscribe; OptInAt records when consent was given.
  Campaigns: ['CampaignId', 'Name', 'Type', 'Status', 'Objective', 'AudienceType', 'AudienceFilterJson',
              'ProductIdsJson', 'StoreSlugsJson', 'Subject', 'PreviewText', 'BodyHtml', 'BodyText', 'CTAUrl',
              'CTAType', 'StartAt', 'EndAt', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'MaxRecipients',
              'SentCount', 'FailedCount', 'LastRunAt', 'SourceKey'],
  CampaignEvents: ['EventId', 'CampaignId', 'CustomerId', 'Email', 'EventType', 'Status', 'CreatedAt',
                   'SentAt', 'FailureReason', 'MetadataJson', 'Attempts'],
  MarketingPreferences: ['CustomerId', 'Email', 'PromotionalEmailOptIn', 'FrequencyLimit',
                         'LastPromotionalEmailAt', 'UpdatedAt', 'OptInAt', 'UnsubscribeToken'],
  // Customer Engagement (Engagement.gs, CESN Stage 2). New tabs only - nothing
  // existing changes. Follow / Like / per-store consent and the in-app
  // notification centre. All start empty, so setupSheets can create and repair
  // their header rows safely (no live data to disturb).
  StoreFollows: ['FollowId', 'CustomerId', 'StoreSlug', 'Status', 'NotifyOn', 'CreatedAt', 'UpdatedAt'],
  StoreLikes: ['LikeId', 'CustomerId', 'StoreSlug', 'Status', 'NotifyOn', 'CreatedAt', 'UpdatedAt'],
  StoreMarketingConsents: ['ConsentId', 'CustomerId', 'StoreSlug', 'Status', 'OptInAt', 'WithdrawnAt', 'CreatedAt', 'UpdatedAt'],
  Notifications: ['NotificationId', 'CustomerId', 'StoreSlug', 'Category', 'Title', 'Body',
                  'ImageUrl', 'DeepLink', 'CampaignId', 'SourceKey', 'ReadAt', 'CreatedAt'],
  // Web Push device tokens (Push.gs, CESN Stage 3). New tab only; empty until a
  // shopper turns notifications on. Never shown to sellers.
  PushSubscriptions: ['SubId', 'CustomerId', 'FcmToken', 'UserAgent', 'Platform', 'Status', 'LastSeenAt', 'CreatedAt'],
  // Smart engine + price-drop intelligence (EngagementEngine.gs, PriceWatch.gs,
  // CESN Stages 4-6). ProductWatch is the per-variant last-seen state the sweep
  // compares against (price drop / back in stock / new arrival); CesnAudit logs
  // every event the engine emits. Both new, both empty to start.
  ProductWatch: ['WatchId', 'ProductId', 'VariantId', 'StoreSlug', 'PriceType', 'LastPrice', 'PriceSince', 'LastStock', 'LastNotifiedPrice', 'FirstSeenAt', 'UpdatedAt'],
  CesnAudit: ['EventId', 'StoreSlug', 'Category', 'SourceKey', 'Audience', 'Queued', 'SkippedFreq', 'SkippedDup', 'CreatedAt'],
  // Seller engagement campaigns (SellerEngagement.gs, CESN Stage 7).
  EngagementCampaigns: ['CampaignId', 'OwnerId', 'StoreSlug', 'Category', 'Title', 'Body', 'DeepLink', 'ImageUrl',
                        'Status', 'ScheduleAt', 'CreatedAt', 'UpdatedAt', 'CreatedBy', 'Audience', 'Queued', 'SkippedFreq', 'SkippedDup', 'SentAt']
};

// Core data tabs whose absence takes the whole storefront or checkout down, but
// which are deliberately NOT in REQUIRED_TABS: that list also drives setupSheets,
// which rewrites header row 1, and these hold live data (many rows) where that
// would be unsafe. checkSetup therefore only confirms they EXIST - it never
// touches their headers. A missing one here is reported like any other problem.
var CRITICAL_TABS = ['Products', 'Variants', 'Owners', 'Orders', 'Conversations', 'Messages'];

/**
 * Public setup self-check: reports which required tabs/headers are wrong and
 * whether the optional pieces are configured. Deliberately returns only tab
 * names, header names and booleans - never row contents, and never the
 * ADMIN_EMAILS value - because this action is unauthenticated. Header names
 * are already published in README.md, so they are not sensitive.
 */
function actionCheckSetup() {
  var problems = [];
  var tabs = Object.keys(REQUIRED_TABS).map(function (name) {
    var required = REQUIRED_TABS[name];
    var entry = { tab: name, exists: false, missingHeaders: [], untrimmedHeaders: [], unexpectedHeaders: [] };

    var raw;
    try {
      raw = getHeaders(getSheet(name));
    } catch (err) {
      // getSheet throws when the tab does not exist; report it rather than
      // aborting, so one missing tab still yields a full report.
      problems.push('Missing sheet tab: ' + name);
      return entry;
    }
    entry.exists = true;

    var headers = raw.map(function (h) { return String(h); });
    entry.missingHeaders = required.filter(function (h) { return headers.indexOf(h) === -1; });
    entry.unexpectedHeaders = headers.filter(function (h) {
      return h !== '' && required.indexOf(h) === -1;
    });
    // A header with stray whitespace looks correct in the Sheet but never
    // matches, so call it out separately from a plain typo.
    entry.untrimmedHeaders = headers.filter(function (h) {
      return h !== h.trim() && required.indexOf(h.trim()) !== -1;
    });

    if (entry.missingHeaders.length) {
      problems.push(name + ' is missing header(s): ' + entry.missingHeaders.join(', '));
    }
    if (entry.untrimmedHeaders.length) {
      problems.push(name + ' has header(s) with stray spaces: ' + entry.untrimmedHeaders.join(', '));
    }
    return entry;
  });

  // Each .gs file is pasted into the editor by hand, so a file can exist by
  // name yet be empty - which leaves its functions undefined. Probe one
  // function per file to catch that directly.
  var missingFiles = [];
  if (typeof actionRegisterCustomer !== 'function') missingFiles.push('Customers.gs');
  if (typeof actionGetTips !== 'function') missingFiles.push('Admin.gs');
  if (typeof actionSubmitReview !== 'function') missingFiles.push('Reviews.gs');
  // Every product save runs these two - a missing one stops ALL product saves.
  if (typeof validateListing !== 'function') missingFiles.push('ListingRules.gs');
  if (typeof listingSaveGate !== 'function') missingFiles.push('ListingReview.gs');
  if (typeof validateProductOptions !== 'function') missingFiles.push('ProductOptions.gs');
  if (typeof prepareVariantSave !== 'function') missingFiles.push('ProductVariants.gs');
  if (typeof actionGetHeaderAds !== 'function') missingFiles.push('HeaderAds.gs');
  if (typeof sellerBadgeIndex !== 'function') missingFiles.push('Badges.gs');
  // createOrder and the Orders page call into it - a missing file stops checkout.
  if (typeof txOnOrderCreated !== 'function') missingFiles.push('Transactions.gs');
  if (typeof actionGetSellerDashboard !== 'function') missingFiles.push('Dashboards.gs');
  if (typeof actionDriverApply !== 'function') missingFiles.push('Deliveries.gs');
  if (typeof walletBalance !== 'function') missingFiles.push('DriverWallet.gs');
  if (typeof actionPosPush !== 'function') missingFiles.push('IntegrationHub.gs');
  if (typeof runPosOutbox !== 'function') missingFiles.push('IntegrationOutbox.gs');
  if (typeof actionPosStockSync !== 'function') missingFiles.push('PosStockSync.gs');
  if (typeof actionPairPosTill !== 'function') missingFiles.push('PosPairing.gs');
  if (typeof actionPosOpenOrders !== 'function') missingFiles.push('PosOpenOrders.gs');
  if (typeof CategorySuggest === 'undefined') missingFiles.push('CategorySuggest.gs');
  if (typeof placeFromTill !== 'function') missingFiles.push('CategoryAsk.gs');
  // Storefront / checkout / messaging files whose absence takes a whole public
  // flow down. Inventory.gs joined after a deploy that omitted it threw
  // "availableOf is not defined" on every product list and blanked the whole
  // storefront while this check still read setupOk:true (19 Nov 2026).
  if (typeof availableOf !== 'function') missingFiles.push('Inventory.gs');
  if (typeof productGalleryOf !== 'function') missingFiles.push('Images.gs');
  if (typeof markPaidFeatured !== 'function') missingFiles.push('Featuring.gs');
  if (typeof productDetailsListOf !== 'function') missingFiles.push('ProductDetails.gs');
  if (typeof getTopProductsCached !== 'function') missingFiles.push('Products.gs');
  if (typeof actionGetConversation !== 'function') missingFiles.push('Chat.gs');
  if (typeof actionCreateOrder !== 'function') missingFiles.push('Orders.gs');
  if (typeof actionGetInvoiceDocument !== 'function') missingFiles.push('Invoices.gs');
  // Customer engagement (follow/like/consent/notifications) - a missing file
  // disables the store-page follow/like buttons and the notification centre.
  if (typeof actionFollowStore !== 'function') missingFiles.push('Engagement.gs');
  if (typeof actionRegisterPushSubscription !== 'function') missingFiles.push('Push.gs');
  if (typeof emitEngagementEvent !== 'function') missingFiles.push('EngagementEngine.gs');
  if (typeof runEngagementSweep !== 'function') missingFiles.push('PriceWatch.gs');
  if (typeof actionCreateEngagementCampaign !== 'function') missingFiles.push('SellerEngagement.gs');
  if (typeof actionGetCesnAdmin !== 'function') missingFiles.push('CesnAdmin.gs');
  if (missingFiles.length) {
    problems.push('Script file(s) missing or empty: ' + missingFiles.join(', '));
  }

  var adminEmailsSet = false;
  try {
    adminEmailsSet = getAdminEmails().length > 0;
  } catch (err) {
    adminEmailsSet = false;
  }
  if (!adminEmailsSet) {
    problems.push('ADMIN_EMAILS script property is not set (needed only for the admin back-office)');
  }

  // Existence only - getSheet throws when a tab is absent (Db.gs), same as the
  // REQUIRED_TABS audit above. Never reads or rewrites a header.
  CRITICAL_TABS.forEach(function (name) {
    try { getSheet(name); } catch (err) { problems.push('Missing critical tab: ' + name); }
  });

  return ok({
    version: APP_VERSION,
    setupOk: problems.length === 0,
    problems: problems,
    tabs: tabs,
    missingFiles: missingFiles,
    adminEmailsSet: adminEmailsSet
  });
}

/**
 * One-time setup / repair for the tabs in REQUIRED_TABS. Run it from the Apps
 * Script editor: pick setupSheets in the function dropdown and press Run.
 *
 * Deliberately NOT wired into doGet/doPost. The web app is unauthenticated, so
 * an endpoint able to rewrite spreadsheet headers must not be reachable from
 * the internet; keeping this editor-only means it can only be invoked by
 * someone who already has edit access to the script.
 *
 * Creates a missing tab, and rewrites row 1 when the required headers are not
 * all present. It never reads, writes or deletes a data row. Rewriting row 1 is
 * safe on a broken tab because Db.gs matches columns by header NAME: a header
 * that does not match is one appendRowFromObject has never written to, so the
 * cells beneath it are empty by construction. The previous header row is logged
 * either way, so any surprise is recoverable.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActive();
  var lines = [];

  Object.keys(REQUIRED_TABS).forEach(function (name) {
    var required = REQUIRED_TABS[name];
    var sheet = ss.getSheetByName(name);

    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, required.length).setValues([required]);
      lines.push('CREATED   ' + name + ' -> ' + required.join(' | '));
      return;
    }

    // Order-independent: Db.gs looks columns up by name, so a tab whose headers
    // are all present but in a different order is already correct - leave it be
    // rather than shuffling columns that hold data.
    var existing = getHeaders(sheet).map(function (h) { return String(h); });
    var allPresent = required.every(function (h) { return existing.indexOf(h) !== -1; });
    if (allPresent) {
      lines.push('OK        ' + name);
      return;
    }

    sheet.getRange(1, 1, 1, required.length).setValues([required]);
    var line = 'REPAIRED  ' + name +
      '\n            was: ' + (existing.join(' | ') || '(empty)') +
      '\n            now: ' + required.join(' | ');
    if (sheet.getLastRow() > 1) {
      line += '\n            NOTE: this tab already has data rows - check that they still line up.';
    }
    lines.push(line);
  });

  var report = lines.join('\n');
  Logger.log(report);
  return report;
}

/**
 * Diagnostic for a signup/login code that will not verify. Run it from the Apps
 * Script editor (function dropdown -> debugCustomerCodes -> Run), then read the
 * Execution log.
 *
 * Every value is printed via JSON.stringify so invisible characters show up as
 * what they are: "signup" and "signup " are indistinguishable in a cell, but
 * obvious here. That matters because consumeCustomerEmailCode compares these
 * values exactly.
 *
 * Editor-only, never a web action - it reads one-time codes, so it must not be
 * reachable from the internet. Tokens are printed as a prefix plus length
 * rather than in full: enough to match a row, not enough to reuse as a
 * credential if the log is shared.
 */
function debugCustomerCodes() {
  var sheet = getSheet('CustomerCodes');
  var headers = getHeaders(sheet).map(function (h) { return String(h); });
  var rows = sheetToObjects(sheet);
  var now = Date.now();

  var lines = [];
  lines.push('Headers (' + headers.length + '): ' + JSON.stringify(headers));
  lines.push('Expected     : ' + JSON.stringify(REQUIRED_TABS.CustomerCodes));
  lines.push('Headers match: ' + REQUIRED_TABS.CustomerCodes.every(function (h) {
    return headers.indexOf(h) !== -1;
  }));
  lines.push('Data rows: ' + rows.length);
  lines.push('Now: ' + new Date(now).toISOString());

  if (rows.length === 0) {
    lines.push('(no rows - request a code, then run this again)');
  }

  // Newest few only; a long history adds noise without adding signal.
  rows.slice(-5).forEach(function (r) {
    var tok = String(r.Token == null ? '' : r.Token);
    var expiresMs = new Date(r.ExpiresAt).getTime();
    lines.push(
      'row ' + r.__row +
      ' Token=' + (tok ? tok.slice(0, 8) + '...(len ' + tok.length + ')' : '(blank)') +
      ' Email=' + JSON.stringify(String(r.Email)) +
      ' Code=' + JSON.stringify(String(r.Code)) +
      ' Purpose=' + JSON.stringify(String(r.Purpose)) +
      ' Attempts=' + JSON.stringify(String(r.Attempts)) +
      ' ExpiresAt=' + JSON.stringify(String(r.ExpiresAt)) +
      ' expired=' + (isNaN(expiresMs) ? 'UNPARSEABLE' : (expiresMs < now))
    );
  });

  var report = lines.join('\n');
  Logger.log(report);
  return report;
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    switch (params.action) {
      case 'listStores': return jsonOut(actionListStores(params));
      case 'listProducts': return jsonOut(markPaidFeatured(actionListProducts(params)));
      case 'getProduct': return jsonOut(markPaidFeatured(actionGetProduct(params)));
      case 'getStorePublicInfo': return jsonOut(actionGetStorePublicInfo(params));
      case 'getInvoiceDocument': return jsonOut(actionGetInvoiceDocument(params));
      case 'searchProducts': return jsonOut(markPaidFeatured(actionSearchProducts(params)));
      case 'listTopProducts': return jsonOut(markPaidFeatured(actionListTopProducts()));
      case 'listTopStores': return jsonOut(actionListTopStores());
      case 'getHomePageData': return jsonOut(markPaidFeatured(actionGetHomePageData()));
      case 'getTips': return jsonOut(markPaidFeatured(actionGetTips(params)));
      case 'listProductReviews': return jsonOut(actionListProductReviews(params));
      case 'listCategories': return jsonOut(actionListCategories());
      case 'getHeaderAds': return jsonOut(actionGetHeaderAds());
      case 'siteStats': return jsonOut(actionSiteStats());
      // Deploy health probe: no auth, no Sheets access, so it answers even on a
      // half-configured project - it can only report the running build or, if
      // absent, prove the deployment is stale.
      case 'getVersion': return jsonOut(ok({ version: APP_VERSION }));
      case 'checkSetup': return jsonOut(actionCheckSetup());
      default: return jsonOut(fail('Unknown action: ' + params.action));
    }
  } catch (err) {
    return jsonOut(fail(publicErrorMessage(err, 'GET ' + (e && e.parameter && e.parameter.action))));
  }
}

function doPost(e) {
  try {
    var body = parsePostBody(e);
    var action = body.action;

    if (PUBLIC_POST_ACTIONS.indexOf(action) !== -1) {
      var rateLimitFail = checkChatRateLimit(action, body);
      if (rateLimitFail) return jsonOut(rateLimitFail);

      switch (action) {
        case 'registerOwner': return jsonOut(actionRegisterOwner(body));
        case 'loginOwner': return jsonOut(actionLoginOwner(body));
        case 'ownerFromCustomer': return jsonOut(actionOwnerFromCustomer(body));
        case 'createOrder': return jsonOut(actionCreateOrder(body));
        case 'createBookingRequest': return jsonOut(actionCreateBookingRequest(body));
        case 'verifyLoginCode': return jsonOut(actionVerifyLoginCode(body));
        case 'saveAbandonedCart': return jsonOut(actionSaveAbandonedCart(body));
        case 'recordProductViews': return jsonOut(actionRecordProductViews(body));
        case 'recordStoreVisit': return jsonOut(actionRecordStoreVisit(body));
        case 'sendMessage': return jsonOut(actionSendMessage(body));
        case 'getConversation': return jsonOut(actionGetConversation(body));
        case 'markAsRead': return jsonOut(actionMarkAsRead(body));
        case 'sendChatImage': return jsonOut(actionSendChatImage(body));
        case 'setTyping': return jsonOut(actionSetTyping(body));
        case 'registerCustomer': return jsonOut(actionRegisterCustomer(body));
        case 'verifyCustomerEmail': return jsonOut(actionVerifyCustomerEmail(body));
        case 'loginCustomer': return jsonOut(actionLoginCustomer(body));
        case 'googleSignIn': return jsonOut(actionGoogleSignIn(body));
        case 'firebaseSignIn': return jsonOut(actionFirebaseSignIn(body));
        case 'customerPasswordLogin': return jsonOut(actionCustomerPasswordLogin(body));
        case 'resendCustomerCode': return jsonOut(actionResendCustomerCode(body));
        case 'requestCustomerPasswordReset': return jsonOut(actionRequestCustomerPasswordReset(body));
        case 'resetCustomerPassword': return jsonOut(actionResetCustomerPassword(body));
        case 'checkCustomerLink': return jsonOut(actionCheckCustomerLink(body));
        case 'requestCustomerEmailVerification': return jsonOut(actionRequestCustomerEmailVerification(body));
        case 'logoutAllCustomerSessions': return jsonOut(actionLogoutAllCustomerSessions(body));
        case 'facebookSignIn': return jsonOut(actionFacebookSignIn(body));
        case 'unlinkProvider': return jsonOut(actionUnlinkProvider(body));
        case 'getSellerApplication': return jsonOut(actionGetSellerApplication(body));
        case 'verifyCustomerLogin': return jsonOut(actionVerifyCustomerLogin(body));
        case 'getCustomerProfile': return jsonOut(actionGetCustomerProfile(body));
        case 'getCustomerStore': return jsonOut(actionGetCustomerStore(body));
        case 'logoutCustomer': return jsonOut(actionLogoutCustomer(body));
        case 'updateCustomerOrder': return jsonOut(actionUpdateCustomerOrder(body));
        case 'updateCustomerBooking': return jsonOut(actionUpdateCustomerBooking(body));
        case 'setCustomerOrderArchived': return jsonOut(actionSetCustomerOrderArchived(body));
        case 'setCustomerBookingArchived': return jsonOut(actionSetCustomerBookingArchived(body));
        case 'listCustomerOrders': return jsonOut(actionListCustomerOrders(body));
        case 'listCustomerBookings': return jsonOut(actionListCustomerBookings(body));
        case 'updateCustomerProfile': return jsonOut(actionUpdateCustomerProfile(body));
        case 'getCustomerInbox': return jsonOut(actionGetCustomerInbox(body));
        case 'claimCustomerChats': return jsonOut(actionClaimCustomerChats(body));
        case 'getMarketingPreference': return jsonOut(actionGetMarketingPreference(body));
        case 'setMarketingPreference': return jsonOut(actionSetMarketingPreference(body));
        case 'unsubscribeMarketing': return jsonOut(actionUnsubscribeMarketing(body));
        case 'recordMarketingClick': return jsonOut(actionRecordMarketingClick(body));
        case 'followStore': return jsonOut(actionFollowStore(body));
        case 'unfollowStore': return jsonOut(actionUnfollowStore(body));
        case 'likeStore': return jsonOut(actionLikeStore(body));
        case 'unlikeStore': return jsonOut(actionUnlikeStore(body));
        case 'getStoreEngagement': return jsonOut(actionGetStoreEngagement(body));
        case 'setStoreMarketingConsent': return jsonOut(actionSetStoreMarketingConsent(body));
        case 'getFavouriteStores': return jsonOut(actionGetFavouriteStores(body));
        case 'setStoreNotifyPreference': return jsonOut(actionSetStoreNotifyPreference(body));
        case 'getNotifications': return jsonOut(actionGetNotifications(body));
        case 'markNotificationRead': return jsonOut(actionMarkNotificationRead(body));
        case 'registerPushSubscription': return jsonOut(actionRegisterPushSubscription(body));
        case 'unregisterPushSubscription': return jsonOut(actionUnregisterPushSubscription(body));
        case 'submitReview': return jsonOut(actionSubmitReview(body));
        case 'getTxRoom': return jsonOut(actionGetTxRoom(body));
        case 'sendTxMessage': return jsonOut(actionSendTxMessage(body));
        case 'uploadTxEvidence': return jsonOut(actionUploadTxEvidence(body));
        case 'getTxEvidence': return jsonOut(actionGetTxEvidence(body));
        case 'txSetEvidenceCategory': return jsonOut(actionTxSetEvidenceCategory(body));
        case 'txSubmitPayment': return jsonOut(actionTxSubmitPayment(body));
        case 'txVerifyPayment': return jsonOut(actionTxVerifyPayment(body));
        case 'txChecklist': return jsonOut(actionTxChecklist(body));
        case 'txMarkReady': return jsonOut(actionTxMarkReady(body));
        case 'txDispatch': return jsonOut(actionTxDispatch(body));
        case 'txMarkDelivered': return jsonOut(actionTxMarkDelivered(body));
        case 'txHandover': return jsonOut(actionTxHandover(body));
        case 'txConfirmReceipt': return jsonOut(actionTxConfirmReceipt(body));
        case 'txOpenDispute': return jsonOut(actionTxOpenDispute(body));
        case 'txRespondDispute': return jsonOut(actionTxRespondDispute(body));
        case 'txCancel': return jsonOut(actionTxCancel(body));
        case 'txRecordRefund': return jsonOut(actionTxRecordRefund(body));
        case 'txConfirmRefund': return jsonOut(actionTxConfirmRefund(body));
        case 'adminTxDispute': return jsonOut(actionAdminTxDispute(body));
        case 'adminTxException': return jsonOut(actionAdminTxException(body));
        case 'adminTxCorrectReceipt': return jsonOut(actionAdminTxCorrectReceipt(body));
        case 'adminTxComplete': return jsonOut(actionAdminTxComplete(body));
        case 'adminTxHold': return jsonOut(actionAdminTxHold(body));
        case 'adminTxNote': return jsonOut(actionAdminTxNote(body));
        case 'adminTxRedactEvidence': return jsonOut(actionAdminTxRedactEvidence(body));
        case 'driverApply': return jsonOut(actionDriverApply(body));
        case 'getDriverHome': return jsonOut(actionGetDriverHome(body));
        case 'driverSetAvailable': return jsonOut(actionDriverSetAvailable(body));
        case 'driverAcceptJob': return jsonOut(actionDriverAcceptJob(body));
        case 'driverUpdateJob': return jsonOut(actionDriverUpdateJob(body));
        case 'driverUploadProof': return jsonOut(actionDriverUploadProof(body));
        case 'driverShareLocation': return jsonOut(actionDriverShareLocation(body));
        case 'txRequestDriver': return jsonOut(actionTxRequestDriver(body));
        case 'txCancelDriverJob': return jsonOut(actionTxCancelDriverJob(body));
        case 'txMarkDriverPaid': return jsonOut(actionTxMarkDriverPaid(body));
        case 'posPush': return jsonOut(actionPosPush(body));
        case 'posBrandSync': return jsonOut(actionPosBrandSync(body));
        case 'posStockSync': return jsonOut(actionPosStockSync(body));
        case 'pairPosTill': return jsonOut(actionPairPosTill(body));
        case 'posOpenOrders': return jsonOut(actionPosOpenOrders(body));
        case 'posWaiting': return jsonOut(actionPosWaiting(body));
        case 'smsPairDevice': return jsonOut(actionSmsPairDevice(body));
        case 'smsDeviceSync': return jsonOut(actionSmsDeviceSync(body));
        case 'smsDeviceRotate': return jsonOut(actionSmsDeviceRotate(body));
        case 'smsOptOut': return jsonOut(actionSmsOptOut(body));
        case 'geoPlaces': return jsonOut(actionGeoPlaces());
        case 'txJobMessage': return jsonOut(actionTxJobMessage(body));
        case 'txProposeFee': return jsonOut(actionTxProposeFee(body));
        case 'txAgreeFee': return jsonOut(actionTxAgreeFee(body));
        case 'txSubmitJobPayment': return jsonOut(actionTxSubmitJobPayment(body));
        case 'driverSetPayoutDetails': return jsonOut(actionDriverSetPayoutDetails(body));
        case 'driverClaimPayout': return jsonOut(actionDriverClaimPayout(body));
        case 'driverJobMessage': return jsonOut(actionDriverJobMessage(body));
        case 'driverProposeFee': return jsonOut(actionDriverProposeFee(body));
        case 'driverAgreeFee': return jsonOut(actionDriverAgreeFee(body));
      }
    }

    if (action === 'logoutOwner') return jsonOut(actionLogoutOwner(body));

    // Contacts & SMS (SmsCampaigns.gs): one gate for the store's sign-in, its
    // Google Sheets add-on key, and admins - see SMS_ACTIONS for who may call what.
    if (typeof SMS_ACTIONS !== 'undefined' && Object.prototype.hasOwnProperty.call(SMS_ACTIONS, action)) {
      return jsonOut(dispatchSmsAction(action, body));
    }

    if (PROTECTED_POST_ACTIONS.indexOf(action) !== -1) {
      var owner;
      try {
        owner = requireAuth(body.token);
      } catch (authErr) {
        return jsonOut(fail(publicErrorMessage(authErr, 'auth')));
      }

      switch (action) {
        case 'getOwnerProfile': return jsonOut(actionGetOwnerProfile(owner));
        case 'updateOwnerProfile': return jsonOut(actionUpdateOwnerProfile(owner, body));
        case 'listOwnerProducts': return jsonOut(actionListOwnerProducts(owner, body));
        case 'createProduct':
        case 'updateProduct': return jsonOut(actionCreateOrUpdateProduct(owner, body));
        case 'deleteProduct': return jsonOut(actionDeleteProduct(owner, body));
        case 'uploadProductImage': return jsonOut(actionUploadProductImage(owner, body));
        case 'uploadStoreLogo': return jsonOut(actionUploadStoreLogo(owner, body));
        case 'uploadStoreCover': return jsonOut(actionUploadStoreCover(owner, body));
        case 'uploadOwnerIdLicense': return jsonOut(actionUploadOwnerIdLicense(owner, body));
        case 'listOwnerOrders': return jsonOut(actionListOwnerOrders(owner, body));
        case 'updateOrderStatus': return jsonOut(actionUpdateOrderStatus(owner, body));
        case 'setStoreStatus': return jsonOut(actionSetStoreStatus(owner, body));
        case 'listOwnerBookings': return jsonOut(actionListOwnerBookings(owner, body));
        case 'updateBookingStatus': return jsonOut(actionUpdateBookingStatus(owner, body));
        case 'addOwnBooking': return jsonOut(actionAddOwnBooking(owner, body));
        case 'enable2FARequest': return jsonOut(actionEnable2FARequest(owner));
        case 'confirm2FASetup': return jsonOut(actionConfirm2FASetup(owner, body));
        case 'disable2FA': return jsonOut(actionDisable2FA(owner));
        case 'requestEmailChange': return jsonOut(actionRequestEmailChange(owner, body));
        case 'confirmEmailChange': return jsonOut(actionConfirmEmailChange(owner, body));
        case 'getVendorConversations': return jsonOut(actionGetVendorConversations(owner, body));
        case 'deleteConversation': return jsonOut(actionDeleteConversation(owner, body));
        case 'archiveConversation': return jsonOut(actionArchiveConversation(owner, body));
        case 'getUnreadCount': return jsonOut(actionGetUnreadCount(owner));
        case 'listFeatured': return jsonOut(actionListFeatured(owner, body));
        case 'addFeatured': return jsonOut(actionAddFeatured(owner, body));
        case 'removeFeatured': return jsonOut(actionRemoveFeatured(owner, body));
        case 'listSellerBadges': return jsonOut(actionListSellerBadges(owner, body));
        case 'setSellerBadgeOverride': return jsonOut(actionSetSellerBadgeOverride(owner, body));
        case 'listWholesalers': return jsonOut(actionListWholesalers(owner));
        case 'listStoreTrust': return jsonOut(actionListStoreTrust(owner));
        case 'setStoreTrust': return jsonOut(actionSetStoreTrust(owner, body));
        case 'setWholesaleVerified': return jsonOut(actionSetWholesaleVerified(owner, body));
        case 'startFeaturePurchase': return jsonOut(actionStartFeaturePurchase(owner, body));
        case 'listMyFeaturePurchases': return jsonOut(actionListMyFeaturePurchases(owner));
        case 'submitFeaturePayment': return jsonOut(actionSubmitFeaturePayment(owner, body));
        case 'listFeaturePurchases': return jsonOut(actionListFeaturePurchases(owner));
        case 'setFeaturePurchaseStatus': return jsonOut(actionSetFeaturePurchaseStatus(owner, body));
        case 'setFeatureBankMatched': return jsonOut(actionSetFeatureBankMatched(owner, body));
        case 'adminSearch': return jsonOut(actionAdminSearch(owner, body));
        case 'adminStoreAnalytics': return jsonOut(actionAdminStoreAnalytics(owner, body));
        case 'getStoreEngagementAudiences': return jsonOut(actionGetStoreEngagementAudiences(owner, body));
        case 'createEngagementCampaign': return jsonOut(actionCreateEngagementCampaign(owner, body));
        case 'updateEngagementCampaign': return jsonOut(actionUpdateEngagementCampaign(owner, body));
        case 'previewEngagementCampaign': return jsonOut(actionPreviewEngagementCampaign(owner, body));
        case 'listEngagementCampaigns': return jsonOut(actionListEngagementCampaigns(owner));
        case 'sendEngagementCampaign': return jsonOut(actionSendEngagementCampaign(owner, body));
        case 'setEngagementCampaignStatus': return jsonOut(actionSetEngagementCampaignStatus(owner, body));
        case 'getCesnAdmin': return jsonOut(actionGetCesnAdmin(owner));
        case 'setCesnConfig': return jsonOut(actionSetCesnConfig(owner, body));
        case 'getInventory': return jsonOut(actionGetInventory(owner));
        case 'receiveStock': return jsonOut(actionReceiveStock(owner, body));
        case 'adjustStock': return jsonOut(actionAdjustStock(owner, body));
        case 'posStockSyncOwner': return jsonOut(actionPosStockSyncOwner(owner, body));
        case 'posWaitingOwner': return jsonOut(actionPosWaitingOwner(owner));
        case 'createPosTillCode': return jsonOut(actionCreatePosTillCode(owner));
        case 'listPosTills': return jsonOut(actionListPosTills(owner));
        case 'removePosTill': return jsonOut(actionRemovePosTill(owner, body));
        case 'setPosTillOrders': return jsonOut(actionSetPosTillOrders(owner, body));
        case 'updateStockSettings': return jsonOut(actionUpdateStockSettings(owner, body));
        case 'listStockMovements': return jsonOut(actionListStockMovements(owner, body));
        case 'listInventoryConnections': return jsonOut(actionListInventoryConnections(owner));
        case 'saveInventoryConnection': return jsonOut(actionSaveInventoryConnection(owner, body));
        case 'deleteInventoryConnection': return jsonOut(actionDeleteInventoryConnection(owner, body));
        case 'previewInventoryImport': return jsonOut(actionPreviewInventoryImport(owner, body));
        case 'applyInventoryImport': return jsonOut(actionApplyInventoryImport(owner, body));
        case 'listSyncJobs': return jsonOut(actionListSyncJobs(owner, body));
        case 'exportInventoryRows': return jsonOut(actionExportInventoryRows(owner));
        case 'testSheetConnection': return jsonOut(actionTestSheetConnection(owner, body));
        case 'syncNow': return jsonOut(actionSyncNow(owner, body));
        case 'listSyncConflicts': return jsonOut(actionListSyncConflicts(owner));
        case 'resolveSyncConflict': return jsonOut(actionResolveSyncConflict(owner, body));
        case 'listLocations': return jsonOut(actionListLocations(owner));
        case 'saveLocation': return jsonOut(actionSaveLocation(owner, body));
        case 'archiveLocation': return jsonOut(actionArchiveLocation(owner, body));
        case 'transferStock': return jsonOut(actionTransferStock(owner, body));
        case 'listSuppliers': return jsonOut(actionListSuppliers(owner));
        case 'saveSupplier': return jsonOut(actionSaveSupplier(owner, body));
        case 'archiveSupplier': return jsonOut(actionArchiveSupplier(owner, body));
        case 'inventoryReport': return jsonOut(actionInventoryReport(owner, body));
        case 'adminInventoryOverview': return jsonOut(actionAdminInventoryOverview(owner));
        case 'adminSetStoreType': return jsonOut(actionAdminSetStoreType(owner, body));
        case 'adminListPosStores': return jsonOut(actionAdminListPosStores(owner));
        case 'adminSetPosStore': return jsonOut(actionAdminSetPosStore(owner, body));
        case 'posHubStatus': return jsonOut(actionPosHubStatus(owner));
        case 'createPosConnection': return jsonOut(actionCreatePosConnection(owner, body));
        case 'rotatePosSecret': return jsonOut(actionRotatePosSecret(owner, body));
        case 'updatePosConnection': return jsonOut(actionUpdatePosConnection(owner, body));
        case 'setPosConnectionState': return jsonOut(actionSetPosConnectionState(owner, body));
        case 'testPosWebhook': return jsonOut(actionTestPosWebhook(owner, body));
        case 'listIntegrationMappings': return jsonOut(actionListIntegrationMappings(owner, body));
        case 'saveIntegrationMapping': return jsonOut(actionSaveIntegrationMapping(owner, body));
        case 'retireIntegrationMapping': return jsonOut(actionRetireIntegrationMapping(owner, body));
        case 'listIntegrationEvents': return jsonOut(actionListIntegrationEvents(owner, body));
        case 'resolveIntegrationEvent': return jsonOut(actionResolveIntegrationEvent(owner, body));
        case 'listExternalSales': return jsonOut(actionListExternalSales(owner, body));
        case 'listIntegrationOutbox': return jsonOut(actionListIntegrationOutbox(owner, body));
        case 'retryIntegrationOutbox': return jsonOut(actionRetryIntegrationOutbox(owner, body));
        case 'sendIntegrationOutboxNow': return jsonOut(actionSendIntegrationOutboxNow(owner));
        case 'getMarketingOverview': return jsonOut(actionGetMarketingOverview(owner));
        // Seller Campaign Studio (SellerCampaigns.gs)
        case 'getCampaignStudio': return jsonOut(actionGetCampaignStudio(owner));
        case 'getInvoiceSettings': return jsonOut(actionGetInvoiceSettings(owner));
        case 'saveInvoiceSettings': return jsonOut(actionSaveInvoiceSettings(owner, body));
        case 'previewInvoiceDesign': return jsonOut(actionPreviewInvoiceDesign(owner, body));
        case 'sendInvoice': return jsonOut(actionSendInvoice(owner, body));
        case 'listOrderDocuments': return jsonOut(actionListOrderDocuments(owner, body));
        case 'setStoreBrandColor': return jsonOut(actionSetStoreBrandColor(owner, body));
        case 'getStoreLogoData': return jsonOut(actionGetStoreLogoData(owner));
        case 'saveCampaignDraft': return jsonOut(actionSaveCampaignDraft(owner, body));
        case 'startCampaignPayment': return jsonOut(actionStartCampaignPayment(owner, body));
        case 'submitCampaignPayment': return jsonOut(actionSubmitCampaignPayment(owner, body));
        case 'campaignAction': return jsonOut(actionCampaignAction(owner, body));
        case 'extendCampaign': return jsonOut(actionExtendCampaign(owner, body));
        case 'getCampaignDetail': return jsonOut(actionGetCampaignDetail(owner, body));
        case 'estimateCampaignReach': return jsonOut(actionEstimateCampaignReach(owner, body));
        case 'previewSellerCampaign': return jsonOut(actionPreviewSellerCampaign(owner, body));
        case 'adminListCampaigns': return jsonOut(actionAdminListCampaigns(owner, body));
        case 'adminGetCampaign': return jsonOut(actionAdminGetCampaign(owner, body));
        case 'adminDecideCampaignPayment': return jsonOut(actionAdminDecideCampaignPayment(owner, body));
        case 'adminReviewCampaign': return jsonOut(actionAdminReviewCampaign(owner, body));
        case 'adminCampaignAction': return jsonOut(actionAdminCampaignAction(owner, body));
        case 'adminRecordCampaignRefund': return jsonOut(actionAdminRecordCampaignRefund(owner, body));
        case 'createMarketingCampaign': return jsonOut(actionCreateMarketingCampaign(owner, body));
        case 'setMarketingCampaignStatus': return jsonOut(actionSetMarketingCampaignStatus(owner, body));
        case 'setMarketingPaused': return jsonOut(actionSetMarketingPaused(owner, body));
        case 'previewMarketingCampaign': return jsonOut(actionPreviewMarketingCampaign(owner, body));
        case 'getMarketingStats': return jsonOut(actionGetMarketingStats(owner));
        case 'runMarketingGeneration': return jsonOut(actionRunMarketingGeneration(owner));
        case 'setBadgeConfig': return jsonOut(actionSetBadgeConfig(owner, body));
        case 'recomputeBadges': return jsonOut(actionRecomputeBadges(owner));
        case 'requestCategory': return jsonOut(actionRequestCategory(owner, body));
        case 'listMyReviewCases': return jsonOut(actionListMyReviewCases(owner));
        case 'listReviewCases': return jsonOut(actionListReviewCases(owner, body));
        case 'getReviewCase': return jsonOut(actionGetReviewCase(owner, body));
        case 'reviewCaseAction': return jsonOut(actionReviewCaseAction(owner, body));
        case 'adminListCategories': return jsonOut(actionAdminListCategories(owner));
        case 'adminSaveCategory': return jsonOut(actionAdminSaveCategory(owner, body));
        case 'listAuditLog': return jsonOut(actionListAuditLog(owner, body));
        case 'uploadVariantImage': return jsonOut(actionUploadVariantImage(owner, body));
        case 'setVariantImages': return jsonOut(actionSetVariantImages(owner, body));
        case 'uploadProductPhoto': return jsonOut(actionUploadProductPhoto(owner, body));
        case 'setProductPhotos': return jsonOut(actionSetProductPhotos(owner, body));
        case 'findSimilarProducts': return jsonOut(actionFindSimilarProducts(owner, body));
        case 'adminListHeaderAds': return jsonOut(actionAdminListHeaderAds(owner));
        case 'adminSaveHeaderAd': return jsonOut(actionAdminSaveHeaderAd(owner, body));
        case 'adminReorderHeaderAds': return jsonOut(actionAdminReorderHeaderAds(owner, body));
        case 'adminDeleteHeaderAd': return jsonOut(actionAdminDeleteHeaderAd(owner, body));
        case 'adminListTxDisputes': return jsonOut(actionAdminListTxDisputes(owner, body));
        case 'adminGetTxConfig': return jsonOut(actionAdminGetTxConfig(owner));
        case 'adminSaveTxConfig': return jsonOut(actionAdminSaveTxConfig(owner, body));
        case 'getSellerDashboard': return jsonOut(actionGetSellerDashboard(owner, body));
        case 'getAdminOverview': return jsonOut(actionGetAdminOverview(owner, body));
        case 'adminListDeliveries': return jsonOut(actionAdminListDeliveries(owner, body));
        case 'adminSetDriverStatus': return jsonOut(actionAdminSetDriverStatus(owner, body));
        case 'adminConfirmJobPayment': return jsonOut(actionAdminConfirmJobPayment(owner, body));
        case 'adminRejectJobPayment': return jsonOut(actionAdminRejectJobPayment(owner, body));
        case 'adminMarkJobRefunded': return jsonOut(actionAdminMarkJobRefunded(owner, body));
        case 'adminListPayouts': return jsonOut(actionAdminListPayouts(owner, body));
        case 'adminMarkPayoutPaid': return jsonOut(actionAdminMarkPayoutPaid(owner, body));
        case 'adminReversePayout': return jsonOut(actionAdminReversePayout(owner, body));
        case 'adminAdjustDriverWallet': return jsonOut(actionAdminAdjustDriverWallet(owner, body));
        case 'adminResolveJobPayment': return jsonOut(actionAdminResolveJobPayment(owner, body));
        case 'adminListSellerApplications': return jsonOut(actionAdminListSellerApplications(owner, body));
        case 'adminReviewSellerApplication': return jsonOut(actionAdminReviewSellerApplication(owner, body));
        case 'adminFindShoppers': return jsonOut(actionAdminFindShoppers(owner, body));
        case 'adminSetShopperClosed': return jsonOut(actionAdminSetShopperClosed(owner, body));
        case 'adminDriverDocs': return jsonOut(actionAdminDriverDocs(owner, body));
      }
    }

    return jsonOut(fail('Unknown action: ' + action));
  } catch (err) {
    return jsonOut(fail(publicErrorMessage(err, 'POST ' + action)));
  }
}
