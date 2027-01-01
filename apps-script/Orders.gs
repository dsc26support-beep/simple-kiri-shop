/**
 * Order creation and management.
 *
 * The exec URL is public and unauthenticated for createOrder, so prices and
 * the order reference are always derived server-side from the live Variants
 * rows - the client's submitted prices are never trusted.
 */

var VALID_ORDER_STATUSES = ['Pending Payment', 'Paid', 'Fulfilled', 'Cancelled'];

// Villages a truck route physically reaches at the South Tarawa/North Tarawa
// causeway boundary - fuzzy-matched (case/1-typo insensitive) against
// whichever village the customer selects. Used both as an inclusion list (a
// South Tarawa vendor's truck can reach these North Tarawa villages) and as
// an exclusion list (a North Tarawa vendor's truck can NOT reach these three
// villages within their own island - same list, opposite effect).
var TRUCK_ELIGIBLE_VILLAGES = ['buota', 'abatao', 'tabiteuea'];

function customerVillageMatchesTruckList(customerVillage) {
  var villageWords = String(customerVillage || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; });
  return villageWords.some(function (w) {
    return TRUCK_ELIGIBLE_VILLAGES.some(function (target) { return wordsAreEquivalent(w, target); });
  });
}

/**
 * THE ONE QUESTION ABOUT ROUTES: may off-island freight (ship or air cargo)
 * move from the seller's island to the customer's?
 *
 * Truck is not asked here - it is a same-island question, plus the one
 * causeway exception, and each branch below decides it for itself.
 *
 * THE LINE ISLANDS CORRIDOR. Tabuaeran and Teraina have no freight route of
 * their own: everything moves through Kiritimati. So they connect to
 * Kiritimati and to nothing else, in either direction - including Tarawa,
 * which they could reach until this rule existed. Offering a direct Tarawa
 * route would be a promise the boats do not keep, and an order that strands
 * somewhere is worse than an order never taken.
 *
 * Two consequences worth naming, because neither was written down and both
 * fall out of "Kiritimati only":
 *   - Tabuaeran <-> Teraina is NO. They are both corridor islands; neither is
 *     Kiritimati.
 *   - A Tarawa store can no longer reach Tabuaeran or Teraina, and they
 *     cannot reach it. That is a route removed, not just one not added.
 *
 * Everything outside the corridor is unchanged: South Tarawa reaches every
 * other island, and every other island reaches South Tarawa and nowhere else.
 */
function isLineOuterIsland(island) {
  return island === 'Tabuaeran' || island === 'Teraina';
}

function offIslandRouteExists(storeIsland, customerIsland) {
  if (storeIsland === customerIsland) return false;
  if (isLineOuterIsland(storeIsland)) return customerIsland === 'Kiritimati';
  if (isLineOuterIsland(customerIsland)) return storeIsland === 'Kiritimati';
  if (storeIsland === 'South Tarawa') return true;
  return customerIsland === 'South Tarawa';
}

/**
 * Mirrors the client-side eligibility check in checkout.js - re-derived here
 * so a crafted request can't unlock a delivery method the UI would have
 * hidden (e.g. Ship under the $500 minimum, or Air Cargo across a route the
 * store doesn't actually serve).
 *
 * Eligibility is organized around the VENDOR's own island, with every
 * off-island question delegated to offIslandRouteExists above:
 *  - South Tarawa vendor: truck to South Tarawa + the 3 listed North Tarawa
 *    villages; ship and air wherever a route exists (air additionally never
 *    to North Tarawa).
 *  - North Tarawa vendor: truck to North Tarawa EXCEPT the 3 listed
 *    villages; ship to South Tarawa, the one thing that lets them reach
 *    off-island at all; air never available.
 *  - Any other (outer island) vendor: truck only to their own same island;
 *    ship and air wherever a route exists - South Tarawa for most, the
 *    Kiritimati corridor for the Line Islands.
 *
 * Pick & Pay (in-person pickup at the store, always free) sits outside all
 * of the above - it doesn't involve a physical delivery route, so it's
 * eligible for ANY customer location whenever the vendor has it enabled,
 * unlike truck/ship/airCargo which depend on where the vendor and customer
 * each are.
 */
function computeEligibleDeliveryMethods(owner, customerIsland, customerVillage, subtotal) {
  var eligible = [];
  var storeIsland = owner.Island || '';
  var hasTruck = String(owner.DeliveryTruck) === 'true';
  var hasShip = String(owner.DeliveryShip) === 'true';
  var hasAirCargo = String(owner.DeliveryAirCargo) === 'true';
  var shipOk = hasShip && subtotal >= 500;

  var routeExists = offIslandRouteExists(storeIsland, customerIsland);

  if (storeIsland === 'South Tarawa') {
    if (hasTruck) {
      if (customerIsland === 'South Tarawa') eligible.push('truck');
      else if (customerIsland === 'North Tarawa' && customerVillageMatchesTruckList(customerVillage)) eligible.push('truck');
    }
    if (shipOk && routeExists) eligible.push('ship');
    if (hasAirCargo && routeExists && customerIsland !== 'North Tarawa') eligible.push('airCargo');
  } else if (storeIsland === 'North Tarawa') {
    if (hasTruck && customerIsland === 'North Tarawa' && !customerVillageMatchesTruckList(customerVillage)) eligible.push('truck');
    if (shipOk && routeExists) eligible.push('ship');
    // Air Cargo is never offered by a North Tarawa vendor.
  } else {
    if (hasTruck && customerIsland === storeIsland) eligible.push('truck');
    if (shipOk && routeExists) eligible.push('ship');
    if (hasAirCargo && routeExists) eligible.push('airCargo');
  }

  if (String(owner.DeliveryPickPay) === 'true') eligible.push('pickPay');

  return eligible;
}

// Pick & Pay has no cost field/column - it's always free, deliberately left
// out of this map. DELIVERY_COST_FIELD['pickPay'] is undefined, so the
// actionCreateOrder lookup below resolves to 0 either way, but the delivery
// cost line there spells it out explicitly rather than relying on that.
var DELIVERY_COST_FIELD = { truck: 'DeliveryTruckCost', ship: 'DeliveryShipCost', airCargo: 'DeliveryAirCargoCost' };

// Human-readable delivery-method names for the seller-notification email.
var DELIVERY_METHOD_LABEL = { truck: 'Truck', ship: 'Boat / Ship', airCargo: 'Air Cargo', pickPay: 'Pick & Pay (in-person pickup)' };

function orderMoney(n) {
  return 'AUD ' + (Number(n) || 0).toFixed(2);
}

// Plain-text order notification sent to the seller the moment an order is
// placed. Mirrors the on-screen order summary the customer sees so the vendor
// has the full order in their inbox without opening the dashboard.
function buildSellerOrderEmail(owner, orderId, name, phone, email, island, village, method, deliveryCost, lineItems, subtotal, total, notes, shippingNegotiated) {
  var lines = lineItems.map(function (l) {
    return '- ' + l.qty + ' x ' + l.label + ' = ' + orderMoney(l.lineTotal);
  }).join('\n');
  var methodLabel = DELIVERY_METHOD_LABEL[method] || method;
  // Trailing arg, so any caller that predates it still behaves as before.
  var deliveryText = shippingNegotiated
    ? 'To Be Negotiated - contact the customer to agree the fee'
    : Number(deliveryCost) === 0 ? 'Free' : orderMoney(deliveryCost);

  return 'New order received on Mwakete.\n\n' +
    'Order Ref: ' + orderId + '\n' +
    'Store: ' + owner.StoreName + '\n\n' +
    'Customer: ' + name + '\n' +
    'Phone: ' + (phone || '(not given - Pick up & pay)') + '\n' +
    (email ? 'Email: ' + email + '\n' : '') +
    'Deliver to: ' + village + ', ' + island + '\n' +
    'Delivery Method: ' + methodLabel + ' (' + deliveryText + ')\n\n' +
    'Items:\n' + lines + '\n\n' +
    'Subtotal: ' + orderMoney(subtotal) + '\n' +
    'Delivery: ' + deliveryText + '\n' +
    'Total: ' + orderMoney(total) + '\n\n' +
    'Notes: ' + (notes ? notes : '(none)') + '\n\n' +
    'The customer has been asked to call you to arrange payment.' +
    (siteBaseUrl() ? '\n\nOpen your orders: ' + siteBaseUrl() + '/owner/orders.html' : '');
}

/** Where the buyer follows this order: its room when rooms are on for the store, else their account. '' without a site address. */
function buyerOrderLink(slug, orderId) {
  if (!siteBaseUrl()) return '';
  return typeof txEnabledForStore === 'function' && txEnabledForStore(slug)
    ? siteBaseUrl() + '/order-room.html?order=' + encodeURIComponent(orderId) + '&as=buyer'
    : siteBaseUrl() + '/customer-dashboard.html';
}

/** The buyer's own copy of the order: what, how much, how to pay, and where to follow it. */
function buildBuyerOrderEmail(owner, orderId, name, island, village, method, deliveryCost, lineItems, total, shippingNegotiated, wantsInvoice, link, invoiceNumber) {
  var pay = paymentOptionsOf(owner).labels;
  var deliveryText = shippingNegotiated ? 'fee to be agreed with the store' : Number(deliveryCost) === 0 ? 'free' : orderMoney(deliveryCost);
  return 'Hi ' + name + ',\n\n' +
    owner.StoreName + ' has your order. Order Ref: ' + orderId + '\n\n' +
    lineItems.map(function (l) { return '- ' + l.qty + ' x ' + l.label + ' = ' + orderMoney(l.lineTotal); }).join('\n') + '\n' +
    'Delivery: ' + (DELIVERY_METHOD_LABEL[method] || method) + ' to ' + village + ', ' + island + ' (' + deliveryText + ')\n' +
    'Total: ' + orderMoney(total) + (shippingNegotiated ? ' + the delivery fee' : '') + '\n\n' +
    'How to pay: ' + (pay.length ? 'this store takes ' + pay.join(', ') + '. ' : '') +
    'Ask the store which account or number to use' + (wantsInvoice && !invoiceNumber ? ', and wait for the invoice you asked for' : '') + '. You pay the store, not Mwakete.\n' +
    (invoiceNumber ? 'The invoice you asked for (' + invoiceNumber + ') comes in a separate email.\n' : '') +
    (owner.Phone ? 'Call the store: ' + owner.Phone + '\n' : '') +
    (link ? '\nFollow your order: ' + link + '\n' : '') +
    '\nDid you not order this? Then you can ignore this email.';
}

// Server mirror of the client isCustomerPhoneValid (§16). Local Kiribati
// numbers (+686/00686/686 prefix, or no country code) must start 730 or 630;
// any other explicit country code is overseas and unrestricted. Never rely on
// the frontend check alone - createOrder is public/unauthenticated.
function isCustomerPhoneValid(phone) {
  var s = String(phone || '').replace(/[\s()\-.]/g, '');
  var hasCountryCode = false;
  if (s.charAt(0) === '+') { s = s.slice(1); hasCountryCode = true; }
  else if (s.slice(0, 2) === '00') { s = s.slice(2); hasCountryCode = true; }

  var national, local;
  if (s.slice(0, 3) === '686') { local = true; national = s.slice(3); }
  else if (hasCountryCode) { local = false; national = s; }
  else { local = true; national = s; }

  if (!local) return true;
  return /^(730|630)/.test(national);
}

function actionCreateOrder(body) {
  var slug = body.storeSlug;
  if (!slug) return fail('storeSlug is required');
  var owner = getOwnerBySlug(slug);
  if (!isStoreBrowsable(owner)) return fail('Store not found');
  // Guests are viewers (signedInCustomer). The order goes under the account's
  // email, so it is always in that customer's My Account.
  var customer = signedInCustomer(body.customerSession);
  if (!customer) return signInRequiredFail('place an order');
  if (customer.Email) body.customerEmail = customer.Email;
  // A standby (closed) store still takes orders - same as chat, the order
  // just waits for the owner to come back and process it. See
  // isStoreOpenForBusiness's header comment in Auth.gs.

  var requestedItems = Array.isArray(body.items) ? body.items : [];
  if (requestedItems.length === 0) return fail('Your cart is empty');

  var customerName = String(body.customerName || '').trim();
  var customerPhone = String(body.customerPhone || '').trim();
  var island = String(body.island || '').trim();
  var village = String(body.village || '').trim();
  var deliveryMethod = String(body.deliveryMethod || '').trim();
  var paymentMethod = body.paymentMethod || '';
  // The phone is needed only when something has to be delivered to the buyer
  // (owner decision, Oct 2026): the seller or driver must be able to reach
  // them. Pick up & pay is collected in person, so it is optional there.
  if (!customerName) return fail('Please enter your name');
  if (!customerPhone && deliveryMethod !== 'pickPay') {
    return fail('A phone number is needed for delivery, so the seller or driver can reach you');
  }
  if (customerPhone && !isCustomerPhoneValid(customerPhone)) return fail('Local phone numbers must start with 730 or 630. For an overseas number, include your country code.');
  if (!island || !village) return fail('Island and village are required');
  var nameErr = capLength(customerName, 100, 'Name');
  if (nameErr) return nameErr;
  var islandErr = capLength(island, 100, 'Island');
  if (islandErr) return islandErr;
  var villageErr = capLength(village, 100, 'Village');
  if (villageErr) return villageErr;
  var notesErr = capLength(body.notes, 2000, 'Notes');
  if (notesErr) return notesErr;

  // Retry safety: the checkout sends one requestId per Place Order. A retry
  // of the same request (a dropped connection, a double tap) gets the first
  // answer back - never a second order, never stock reserved twice. Checked
  // inside the lock, so two copies arriving together cannot both get past it.
  var orderRequestId = cleanRequestId(body.requestId);
  var orderCacheKey = orderRequestId ? 'idem:order:' + slug + ':' + orderRequestId : '';
  var orderCache = CacheService.getScriptCache();

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (orderCacheKey) {
      var seen = orderCache.get(orderCacheKey);
      if (seen) {
        try { var prior = JSON.parse(seen); prior.replayed = true; return prior; } catch (e) { /* fall through */ }
      }
    }
    var variantsSheet = getSheet('Variants');
    ensureInventoryColumns(variantsSheet);
    var liveVariants = sheetToObjects(variantsSheet).filter(function (v) {
      return v.OwnerId === owner.OwnerId && v.Status === 'active';
    });
    var products = sheetToObjects(getSheet('Products'));

    var lineItems = [];
    var summaryParts = [];
    var subtotal = 0;
    // Only variants with tracked stock need a write-back below - everything
    // else (StockQty blank) is unlimited and untouched.
    var stockDecrements = [];
    // Bulk prices and minimums go by the whole quantity of a variant in this
    // order, even if it arrives split over two lines.
    var bulk = bulkPricingOn(owner);
    var qtyByVariant = {};
    requestedItems.forEach(function (it) {
      var q = it && (it.qty === undefined || it.qty === null || it.qty === '') ? 1 : Number(it && it.qty);
      if (it && isFinite(q)) qtyByVariant[it.variantId] = (qtyByVariant[it.variantId] || 0) + q;
    });

    for (var i = 0; i < requestedItems.length; i++) {
      var variant = liveVariants.filter(function (v) { return v.VariantId === requestedItems[i].variantId; })[0];
      if (!variant) return fail('One of the items in your cart is no longer available. Please refresh your cart.');

      var rawQty = requestedItems[i].qty === undefined || requestedItems[i].qty === null || requestedItems[i].qty === '' ? 1 : Number(requestedItems[i].qty);
      if (!isFinite(rawQty) || rawQty < 1 || Math.floor(rawQty) !== rawQty || rawQty > 10000) {
        return fail('Please enter a whole-number quantity for every item in your cart.');
      }
      var qty = rawQty;
      var product = products.filter(function (p) { return p.ProductId === variant.ProductId; })[0];
      // A listing that is hidden, held for review or archived can't be bought,
      // even with a variant id copied from an old cart.
      if (!product || product.Status !== 'active') return fail('One of the items in your cart is no longer available. Please refresh your cart.');
      var productName = product ? product.Name : 'Item';
      // What the customer chose, frozen into the order: later renames, price
      // changes or switched-off options never rewrite it.
      var chosen = orderOptionSnapshot(product, variant);
      var lineName = productTypeOfRow(product) === 'single' ? productName : productName + ' - ' + variant.Label;
      var variantQty = qtyByVariant[variant.VariantId] || qty;
      if (bulk && variantQty < minOrderQtyOf(variant)) {
        return fail('The minimum order for ' + lineName + ' is ' + minOrderQtyOf(variant) + '. Please raise the quantity in your cart.');
      }

      // Checked and reserved inside this same lock, so two customers racing
      // the same variant can never both succeed past the last unit - the
      // second one re-reads a ReservedQty the first has already written.
      // Reserved, not deducted (Inventory.gs): physical stock only goes down
      // when the seller marks the order Fulfilled.
      if (isStockTracked(variant)) {
        var reservedSoFar = stockDecrements.filter(function (d) { return d.variant === variant; })
          .reduce(function (sum, d) { return sum + d.qty; }, 0);
        var available = Math.max(0, (availableOf(variant) || 0) - reservedSoFar);
        if (qty > available) {
          var itemLabel = productName + ' - ' + variant.Label;
          return fail(available <= 0
            ? itemLabel + ' is out of stock. Please remove it from your cart.'
            : 'Only ' + available + ' left of ' + itemLabel + '. Please lower the quantity in your cart.');
        }
        stockDecrements.push({ variant: variant, qty: qty, label: productName + ' - ' + variant.Label });
      }

      // From the sheet, never from the browser; rounded to the cent.
      var basePrice = roundMoney(variant.Price);
      if (!(basePrice > 0)) return fail('One of the items in your cart is no longer available. Please refresh your cart.');
      // Bulk price for the quantity bought (wholesale stores only) - never above the normal price.
      var unitPrice = bulk ? tierUnitPrice(basePrice, priceTiersOf(variant), variantQty) : basePrice;
      var lineTotal = roundMoney(unitPrice * qty);
      subtotal = roundMoney(subtotal + lineTotal);

      var line = {
        productId: variant.ProductId,
        variantId: variant.VariantId,
        label: lineName,
        qty: qty,
        unitPrice: unitPrice,
        lineTotal: lineTotal
      };
      if (variant.SKU) line.sku = String(variant.SKU);
      if (chosen) line.options = chosen;
      // Frozen like the options: the order shows it was a bulk price, and
      // what the normal price was, even if the seller changes either later.
      if (unitPrice < basePrice) { line.bulkPrice = true; line.normalPrice = basePrice; }
      lineItems.push(line);
      summaryParts.push(qty + '× ' + lineName);
    }

    var eligibleMethods = computeEligibleDeliveryMethods(owner, island, village, subtotal);
    if (eligibleMethods.indexOf(deliveryMethod) === -1) {
      return fail('That delivery method is not available for your location - please refresh and choose an available option.');
    }
    // A paid method whose cost cell the vendor never filled in means the fee
    // has to be agreed with the store - it is NOT free. Previously the
    // `|| 0` below silently turned a blank cell into $0, so the order was
    // written, totalled and emailed as free delivery. Record it as negotiated
    // instead: DeliveryCost is left blank (not 0) so the vendor can see the
    // fee is still open, and the unknown amount stays out of the total.
    var rawDeliveryCost = deliveryMethod === 'pickPay' ? 0 : owner[DELIVERY_COST_FIELD[deliveryMethod]];
    var shippingNegotiated = deliveryMethod !== 'pickPay' && (rawDeliveryCost === '' || rawDeliveryCost == null);
    var deliveryCost = shippingNegotiated ? 0 : Number(rawDeliveryCost) || 0;
    var total = roundMoney(subtotal + deliveryCost);

    // Unique among existing orders - checked here, inside the lock, so two
    // checkouts at once can't both take the same reference.
    var ordersSheet = getSheet('Orders');
    var orderId = generateOrderRef(slug, function (ref) { return !!findRowById(ordersSheet, 'OrderId', ref); });
    // "I need an invoice" (Invoices.gs): kept only for a store that offers invoices.
    var wantsInvoice = body.wantInvoice === true && typeof invSettings === 'function' && invSettings(owner).enabled;
    if (wantsInvoice) ensureColumn(ordersSheet, 'InvoiceRequested');
    var newOrderRow = {
      InvoiceRequested: wantsInvoice ? 'yes' : '',
      OrderId: orderId,
      OwnerId: owner.OwnerId,
      StoreSlug: slug,
      CustomerName: customerName,
      CustomerPhone: customerPhone,
      CustomerEmail: body.customerEmail || '',
      Island: island,
      Village: village,
      DeliveryAddress: village + ', ' + island,
      DeliveryMethod: deliveryMethod,
      // Blank, not 0, when the fee is still to be agreed - a 0 here would be
      // indistinguishable from genuinely free delivery.
      DeliveryCost: shippingNegotiated ? '' : deliveryCost,
      Notes: body.notes || '',
      PaymentMethod: paymentMethod,
      PaymentReference: orderId,
      ItemsJson: JSON.stringify(lineItems),
      ItemsSummary: summaryParts.join(', '),
      Subtotal: subtotal,
      Total: total,
      Status: 'Pending Payment',
      CreatedAt: nowIso(),
      UpdatedAt: nowIso()
    };
    appendRowFromObject(ordersSheet, newOrderRow);
    // POS & Integration Hub (IntegrationOutbox.gs): sellers who export orders get order.created. Guarded, never throws.
    if (typeof posOutboxOrderCreated === 'function') posOutboxOrderCreated(newOrderRow);
    // Opens the order room when rooms are switched on for this store
    // (Transactions.gs). Never fails the order.
    if (typeof txOnOrderCreated === 'function') txOnOrderCreated({ OrderId: orderId, StoreSlug: slug, Status: 'Pending Payment' });

    if (body.customerEmail) markAbandonedCartConverted(slug, body.customerEmail, orderId);

    // Written only after the order row itself is safely appended, so a
    // failure above never reserves stock for an order that didn't happen.
    if (stockDecrements.length) {
      var plan = planOrderStockChange('released', 'reserved',
        stockDecrements.map(function (d) { return { variantId: d.variant.VariantId, qty: d.qty, label: d.label }; }),
        (function () { var m = {}; stockDecrements.forEach(function (d) { m[d.variant.VariantId] = d.variant; }); return m; })(),
        { orderId: orderId, userId: 'customer', source: 'checkout', notes: 'Order placed' });
      (plan.updates || []).forEach(function (u) {
        updateRowFromObject(variantsSheet, u.variant.__row, { ReservedQty: u.ReservedQty });
      });
      recordStockMovements(plan.movements || []);
      invalidateCache([storeProductsCacheKey(slug)]);
    }
    var orderResponse = {
      ok: true, orderId: orderId, total: total, deliveryMethod: deliveryMethod, deliveryCost: deliveryCost,
      paymentMethod: paymentMethod, store: publicStoreFields(owner), items: lineItems, emailedSeller: false, emailedBuyer: false,
      orderRoom: typeof txEnabledForStore === 'function' && !!txEnabledForStore(slug)
    };
    // Recorded before the lock is released, so a retry that arrives while the
    // seller email is still sending already finds this order.
    if (orderCacheKey) { try { orderCache.put(orderCacheKey, JSON.stringify(orderResponse), 3600); } catch (e) { /* best effort */ } }
  } finally {
    lock.releaseLock();
  }

  // Notify the seller by email now that the order is safely written. Done
  // outside the lock (the send can be slow, and it must not block or roll back
  // a committed order). We report whether it went out via emailedSeller so the
  // customer's confirmation screen can confirm the seller was emailed before
  // showing the "Order Received" page.
  var invoice = wantsInvoice ? invIssueForNewOrder(owner, orderId, customer.Email || body.customerEmail) : null;
  var emailedSeller = false;
  if (owner.Email) {
    emailedSeller = sendAppEmail(
      owner.Email,
      'New order ' + orderId + ' — ' + customerName,
      buildSellerOrderEmail(owner, orderId, customerName, customerPhone, body.customerEmail, island, village, deliveryMethod, deliveryCost, lineItems, subtotal, total, body.notes, shippingNegotiated)
        + (invoice ? '\n\nThe buyer asked for an INVOICE. Mwakete emailed them ' + invoice.Number + ' for you. You can send it again from your Mwakete orders.'
          : wantsInvoice ? '\n\nThe buyer asked for an INVOICE. Send it from this order in your Mwakete orders before they pay.' : '')
    );
  }

  orderResponse.emailedSeller = emailedSeller;
  if (customer.Email) {
    orderResponse.emailedBuyer = sendAppEmail(customer.Email, 'Your order at ' + owner.StoreName + ' - ' + orderId,
      buildBuyerOrderEmail(owner, orderId, customerName, island, village, deliveryMethod, deliveryCost, lineItems, total, shippingNegotiated, wantsInvoice, buyerOrderLink(slug, orderId), invoice && invoice.Number));
  }
  invSendIssued(invoice);
  if (orderCacheKey) { try { orderCache.put(orderCacheKey, JSON.stringify(orderResponse), 3600); } catch (e) { /* best effort */ } }
  return orderResponse;
}

/** {"Colour": "Red", "Size": "M"} for a variant of a product with options, else null. */
function orderOptionSnapshot(product, variant) {
  if (!product || productTypeOfRow(product) !== 'options') return null;
  var options = productOptionsOf(product);
  var values = variantValuesOf(variant);
  var out = {};
  options.forEach(function (o) {
    var v = (o.values || []).filter(function (x) { return x.id === values[o.id]; })[0];
    if (v) out[o.name] = v.label;
  });
  return Object.keys(out).length ? out : null;
}

/**
 * Paginated via body.limit/offset (same shape as actionListStores/
 * actionListOwnerProducts/actionGetVendorConversations) - see
 * docs/production-readiness-report.md Finding 10. Sorted newest-first
 * before slicing so the page boundary is stable across repeated calls
 * (new orders only ever get created, never reordered).
 */
function actionListOwnerOrders(owner, body) {
  body = body || {};
  var allOrders = sheetToObjects(getSheet('Orders')).filter(function (o) { return o.OwnerId === owner.OwnerId; });
  allOrders.sort(function (a, b) { return new Date(b.CreatedAt) - new Date(a.CreatedAt); });

  var limit = clampPageSize(body.limit, DEFAULT_LIST_PAGE_SIZE, MAX_LIST_PAGE_SIZE);
  var offset = Math.max(0, Number(body.offset) || 0);
  var orders = allOrders.slice(offset, offset + limit);
  var tx = typeof txSummariesFor === 'function' ? txSummariesFor(orders, 'seller') : {};
  var docs = typeof invDocsIndex === 'function' ? invDocsIndex() : {};
  var paidBy = typeof txPaidByFor === 'function' ? txPaidByFor(orders) : {};

  var result = orders.map(function (o) {
    var items = [];
    try { items = JSON.parse(o.ItemsJson || '[]'); } catch (e) { /* malformed row, ignore */ }
    return {
      orderId: o.OrderId,
      customerName: o.CustomerName,
      customerPhone: o.CustomerPhone,
      customerEmail: o.CustomerEmail,
      island: o.Island,
      village: o.Village,
      deliveryAddress: o.DeliveryAddress,
      deliveryMethod: o.DeliveryMethod,
      deliveryCost: o.DeliveryCost,
      notes: o.Notes,
      paymentMethod: o.PaymentMethod || paidBy[o.OrderId] || '',
      paymentReference: o.PaymentReference,
      items: items,
      itemsSummary: o.ItemsSummary,
      total: o.Total,
      status: o.Status,
      createdAt: o.CreatedAt,
      // Invoices.gs: did the buyer ask for an invoice, and what has been issued.
      invoiceRequested: String(o.InvoiceRequested) === 'yes',
      documents: docs[o.OrderId] || [],
      // Order room summary, or null when rooms are off for this store.
      room: typeof txRoomAvailable === 'function' && txRoomAvailable(o) ? (tx[o.OrderId] || { flow: 'none' }) : null
    };
  });

  return ok({ orders: result, total: allOrders.length, hasMore: offset + limit < allOrders.length });
}

function actionUpdateOrderStatus(owner, body) {
  if (VALID_ORDER_STATUSES.indexOf(body.status) === -1) return fail('Invalid status');
  var receipt = null;
  // Locked like checkout: the stock move (Inventory.gs) and the status must
  // land together, and must not interleave with a customer reserving the same
  // variety.
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet('Orders');
    var existing = findRowById(sheet, 'OrderId', body.orderId);
    if (!existing || existing.OwnerId !== owner.OwnerId) return fail('Order not found');
    // An order using the order room, or with an open problem report, is not
    // changed from this dropdown (Transactions.gs).
    var roomGuard = typeof txGuardLegacyStatusChange === 'function' ? txGuardLegacyStatusChange(existing, body.status) : null;
    if (roomGuard) return roomGuard;
    if (existing.Status !== body.status) {
      var stock = applyOrderStatusStock(owner, existing, body.status);
      if (!stock.ok) return stock; // stock unchanged, status unchanged
    }
    updateRowFromObject(sheet, existing.__row, { Status: body.status, UpdatedAt: nowIso() });
    // Just paid: the store's receipt (Invoices.gs), issued here and emailed after the lock.
    var wasPaid = ['Paid', 'Fulfilled'].indexOf(String(existing.Status)) !== -1;
    if (!wasPaid && ['Paid', 'Fulfilled'].indexOf(body.status) !== -1 && typeof invIssueReceipt === 'function') {
      receipt = invIssueReceipt(Object.assign({}, existing, { Status: body.status }));
    }
    return ok({});
  } finally {
    lock.releaseLock();
    if (receipt) invSendIssued(receipt);
  }
}
