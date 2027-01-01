// Seller Campaign Studio (owner/campaigns.html; backend apps-script/SellerCampaigns.gs).
//
// The page never decides anything that costs money or reaches a customer:
// prices, payment status, approval and activation all come from the server,
// and every choice offered here (goals, audiences, blocks, colours, button
// words) comes from the server's own config. What this file does is make
// building a campaign feel immediate: a live email canvas, a plain-language
// description and a price that update on every change.
document.addEventListener('DOMContentLoaded', csInit);

const CS_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const CS_STEPS = [
  ['goal', 'Goal'], ['products', 'Products'], ['audience', 'Audience'],
  ['design', 'Design'], ['schedule', 'Schedule'], ['review', 'Review']
];
const CS_STATUS_LABEL = {
  DRAFT: 'Draft', AWAITING_PAYMENT: 'Awaiting payment', PAYMENT_REVIEW: 'Payment under review',
  PAYMENT_REJECTED: 'Payment rejected', AWAITING_APPROVAL: 'Awaiting approval', CHANGES_REQUESTED: 'Changes requested',
  SCHEDULED: 'Scheduled', ACTIVE: 'Active', PAUSED: 'Paused', EXHAUSTED: 'Paid days used',
  COMPLETED: 'Completed', STOPPED: 'Stopped'
};
const CS_STATUS_TONE = {
  DRAFT: 'muted', AWAITING_PAYMENT: 'warn', PAYMENT_REVIEW: 'warn', PAYMENT_REJECTED: 'danger',
  AWAITING_APPROVAL: 'warn', CHANGES_REQUESTED: 'danger', SCHEDULED: 'info', ACTIVE: 'ok', PAUSED: 'muted',
  EXHAUSTED: 'muted', COMPLETED: 'ok', STOPPED: 'muted'
};
const CS_BLOCK_LABEL = { heading: 'Heading', text: 'Text', image: 'Product photo', products: 'Products', button: 'Button', divider: 'Divider', spacer: 'Spacer' };
const CS_BLOCK_ICON = { heading: 'H', text: 'T', image: '▣', products: '☰', button: '▭', divider: '—', spacer: '↕' };

const cs = {
  brand: null, cfg: null, products: [], campaigns: [], storeName: '', storeSlug: '',
  draft: null, step: 0, selected: -1, device: 'desktop', dirty: false, filter: 'all'
};

/* ---------- startup and routing ---------- */

async function csInit() {
  const owner = await Auth.guardOwnerAuth();
  if (!owner) return;
  document.getElementById('store-name-label').textContent = shortStoreName(owner.storeName);
  const statusEl = document.getElementById('cs-status');
  const stop = startLoadingMessage(statusEl);
  const res = await Api.post('getCampaignStudio', { token: Auth.getToken() });
  stop();
  if (!res.ok) { showLoadFailedMessage(statusEl); return; }
  statusEl.textContent = '';
  cs.cfg = res.config;
  cs.products = res.products || [];
  cs.campaigns = res.campaigns || [];
  cs.storeName = res.storeName || owner.storeName || '';
  cs.storeSlug = res.storeSlug || '';
  cs.brand = res.brand || csBrandOf('');
  document.getElementById('cs-rate-line').textContent = csMoney(cs.cfg.dailyRate) + ' per active day';
  if (!cs.cfg.open) {
    const closed = document.getElementById('cs-closed');
    closed.textContent = cs.cfg.closedReason;
    closed.hidden = false;
  }
  wireDialog();

  const editId = getQueryParam('edit');
  const payId = getQueryParam('pay');
  const viewId = getQueryParam('id');
  if (getQueryParam('new') === '1') openBuilder(null);
  else if (editId) openBuilder(cs.campaigns.find((c) => c.campaignId === editId) || null);
  else if (payId) openPay(payId);
  else if (viewId) openDetail(viewId);
  else openOverview();
}

function showView(id) {
  ['cs-overview', 'cs-builder', 'cs-pay', 'cs-detail'].forEach((v) => { document.getElementById(v).hidden = v !== id; });
  window.scrollTo(0, 0);
}

function csMoney(n) {
  const label = APP_CONFIG.CURRENCY_CODE + ' ';
  const v = Math.round(Number(n || 0) * 100) / 100;
  return (v < 0 ? '-' : '') + label + Math.abs(v).toFixed(2);
}

/* ---------- store colour ----------
 * Every email wears the store's own colour (owner decision, Oct 2026): picked
 * from the logo here, confirmed once by the seller, saved to the store and
 * locked for every campaign. The server (scBrand in SellerCampaigns.gs) makes
 * the same readable variants this mirrors for the live canvas, and the server
 * is what the emails use. */
const CS_BRAND_DEFAULT = '#332d63';

function csLum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function csContrast(a, b) { const x = csLum(a), y = csLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function csHex(rgb) { return '#' + rgb.map((v) => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2)).join(''); }
function csRgb(hex) { return [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16)); }

function csBrandOf(color) {
  const raw = /^#[0-9a-f]{6}$/i.test(color || '') ? color.toLowerCase() : '';
  const usable = !!raw && csContrast(raw, '#ffffff') >= 1.3;
  const base = usable ? raw : CS_BRAND_DEFAULT;
  let rgb = csRgb(base), accent = base, guard = 0;
  while (csContrast(accent, '#ffffff') < 4.5 && guard++ < 60) { rgb = rgb.map((v) => v * 0.92); accent = csHex(rgb); }
  return { color: raw, fill: base, onFill: csContrast(base, '#ffffff') >= csContrast(base, '#1a1a1a') ? '#ffffff' : '#1a1a1a', accent, tint: csHex(csRgb(base).map((v) => v + (255 - v) * 0.93)), source: usable ? 'store' : 'default', tooPale: !!raw && !usable };
}

/** The main colours of a logo, most prominent first; near-white and transparent pixels ignored. */
function csLogoColours(img) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  // No smoothing: blended edge pixels would show up as colours the logo does not have.
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, size, size);
  const px = g.getImageData(0, 0, size, size).data;
  const bins = {};
  let counted = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const r = px[i], gr = px[i + 1], b = px[i + 2];
    if (r > 235 && gr > 235 && b > 235) continue;
    const key = (r >> 4) + ',' + (gr >> 4) + ',' + (b >> 4);
    const bin = bins[key] || (bins[key] = { n: 0, r: 0, g: 0, b: 0 });
    bin.n++; bin.r += r; bin.g += gr; bin.b += b;
    counted++;
  }
  // A real logo colour covers a fair share of it; tiny specks are anti-aliasing.
  const found = Object.keys(bins).filter((k) => bins[k].n >= counted * 0.03).map((k) => {
    const x = bins[k];
    const rgb = [x.r / x.n, x.g / x.n, x.b / x.n];
    const sat = (Math.max(...rgb) - Math.min(...rgb)) / 255;
    return { hex: csHex(rgb), rgb, score: x.n * (0.35 + sat) };
  }).sort((a, b) => b.score - a.score);
  const out = [];
  found.forEach((f) => {
    if (out.length < 6 && !out.some((o) => Math.hypot(o.rgb[0] - f.rgb[0], o.rgb[1] - f.rgb[1], o.rgb[2] - f.rgb[2]) < 48)) out.push(f);
  });
  return out.map((o) => o.hex);
}

function csLoadImage(src) {
  return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = src; });
}

function renderBrandCard(colours, note) {
  const box = document.getElementById('cs-brand');
  if (!box) return;
  const b = cs.brand;
  const logo = b.logoUrl ? `<img class="cs-brand-logo" src="${escapeAttr(b.logoUrl)}" alt="Your logo">` : '<span class="cs-brand-logo is-empty" aria-hidden="true"></span>';
  const bar = (x) => `<div class="cs-brand-bar" style="background:${escapeAttr(x.fill || x.accent)};color:${escapeAttr(x.onFill || '#ffffff')}">${b.logoUrl ? `<img src="${escapeAttr(b.logoUrl)}" alt="">` : ''}<span>${escapeHtml(cs.storeName)}</span></div>`;
  if (!colours) {
    box.innerHTML = `${logo}<div class="cs-brand-main">
      <h2>Your store colour</h2>
      ${b.confirmed && b.source === 'store'
        ? `<p class="helper-text">Every campaign email uses your store colour, so customers know it is from you.</p>${bar(b)}`
        : b.logoUrl ? `<p class="helper-text">Pick your store colour from your logo. Until you do, your emails use Mwakete purple.</p>${bar(b)}`
          : `<p class="helper-text">Add your logo in <a href="settings.html">Settings</a> to use your store colour. Until then your emails use Mwakete purple.</p>${bar(b)}`}
      ${b.logoUrl ? `<button type="button" class="btn btn-small btn-light-purple" id="cs-brand-pick">${b.confirmed ? 'Change colour' : 'Pick from my logo'}</button>` : ''}
      ${note ? `<p class="helper-text" role="status">${escapeHtml(note)}</p>` : ''}</div>`;
    const btn = document.getElementById('cs-brand-pick');
    if (btn) btn.addEventListener('click', openBrandPicker);
    return;
  }
  const current = cs.pickColour;
  const preview = Object.assign({}, b, csBrandOf(current));
  box.innerHTML = `${logo}<div class="cs-brand-main">
    <h2>Your store colour</h2>
    <p class="helper-text">${colours.length ? 'These colours are in your logo. Tap the one that is your store colour.' : 'We could not read colours from your logo. Choose your store colour here.'}</p>
    ${colours.length ? `<div class="cs-swatches" role="radiogroup" aria-label="Colours from your logo">${colours.map((c) =>
      `<button type="button" class="cs-swatch${c === current ? ' is-on' : ''}" role="radio" aria-checked="${c === current}" data-brand="${escapeAttr(c)}" style="background:${escapeAttr(c)}"><span class="sr-only">${escapeHtml(c)}</span></button>`).join('')}</div>`
      : `<div class="field"><label for="cs-brand-input">Store colour</label><input type="color" id="cs-brand-input" value="${escapeAttr(current)}"></div>`}
    ${bar(preview)}
    ${preview.tooPale ? '<p class="form-error">This colour is too pale to show in an email, so Mwakete purple would be used. Pick a stronger one.</p>' : ''}
    <div class="cs-brand-actions"><button type="button" class="btn btn-small btn-primary" id="cs-brand-save">Use this colour</button>
      <button type="button" class="btn btn-small" id="cs-brand-cancel">Cancel</button></div>
    ${note ? `<p class="form-error" role="alert">${escapeHtml(note)}</p>` : ''}</div>`;
  box.querySelectorAll('[data-brand]').forEach((s) => s.addEventListener('click', () => { cs.pickColour = s.dataset.brand; renderBrandCard(colours); }));
  const input = document.getElementById('cs-brand-input');
  if (input) input.addEventListener('input', () => { cs.pickColour = input.value; renderBrandCard(colours); document.getElementById('cs-brand-input').focus(); });
  document.getElementById('cs-brand-cancel').addEventListener('click', () => renderBrandCard());
  document.getElementById('cs-brand-save').addEventListener('click', async (e) => {
    const busyDone = setButtonBusy(e.target, 'Saving');
    const res = await Api.post('setStoreBrandColor', { token: Auth.getToken(), color: cs.pickColour });
    if (!res.ok) { renderBrandCard(colours, res.error || 'Not saved. Please try again.'); return; }
    cs.brand = res.brand;
    renderBrandCard(null, res.note || 'Saved. All your campaign emails now use this colour.');
  });
}

async function openBrandPicker() {
  const btn = document.getElementById('cs-brand-pick');
  setButtonBusy(btn, 'Reading your logo');   // the card is redrawn when done
  let colours = [];
  const res = await Api.post('getStoreLogoData', { token: Auth.getToken() });
  if (res.ok && res.readable) {
    try { colours = csLogoColours(await csLoadImage('data:' + res.mimeType + ';base64,' + res.imageBase64)); } catch (e) { colours = []; }
  }
  const usable = colours.filter((c) => csContrast(c, '#ffffff') >= 1.3);
  cs.pickColour = (cs.brand.confirmed && cs.brand.color) || usable[0] || colours[0] || CS_BRAND_DEFAULT;
  renderBrandCard(colours);
}

function csGoal(id) { return (cs.cfg.goals || []).find((g) => g.id === id) || null; }
function csProduct(id) { return cs.products.find((p) => p.productId === id) || null; }

/* ---------- overview ---------- */

function openOverview() {
  showView('cs-overview');
  renderBrandCard();
  // First visit with a logo and no colour yet: suggest one straight away.
  if (cs.brand.logoUrl && !cs.brand.confirmed) openBrandPicker();
  document.querySelectorAll('.cs-filters .cs-chip').forEach((b) => {
    b.addEventListener('click', () => {
      cs.filter = b.dataset.filter;
      document.querySelectorAll('.cs-filters .cs-chip').forEach((x) => {
        x.classList.toggle('is-on', x === b);
        x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      });
      renderList();
    });
  });
  renderList();
}

function renderList() {
  const list = document.getElementById('cs-list');
  const rows = cs.campaigns.filter((c) => cs.filter === 'all' || c.status === cs.filter);
  if (!cs.campaigns.length) {
    list.innerHTML = `
      <div class="cs-empty">
        <div class="cs-empty-art" aria-hidden="true">✉</div>
        <h2>No campaigns yet</h2>
        <p>Build an email about your products in a few minutes, see exactly what customers will get, and pay only ${escapeHtml(csMoney(cs.cfg.dailyRate))} for each day it runs.</p>
        <a class="btn btn-primary" href="campaigns.html?new=1">Create your first campaign</a>
      </div>`;
    return;
  }
  if (!rows.length) { list.innerHTML = '<p class="helper-text">No campaigns with that status.</p>'; return; }
  list.innerHTML = rows.map(cardHtml).join('');
}

function cardHtml(c) {
  const goal = csGoal(c.goal);
  const thumbs = c.productIds.slice(0, 4).map((id) => {
    const p = csProduct(id);
    return p && p.imageUrl ? `<img src="${escapeAttr(p.imageUrl)}" alt="" loading="lazy">` : `<span class="cs-thumb-blank" aria-hidden="true"></span>`;
  }).join('');
  const pay = c.openPayment;
  const days = c.paidDays ? `${c.usedDays} of ${c.paidDays} paid days used` : `${c.days} day${c.days === 1 ? '' : 's'} planned`;
  const primary = ['AWAITING_PAYMENT', 'PAYMENT_REJECTED'].includes(c.status)
    ? `<a class="btn btn-primary btn-small" href="campaigns.html?pay=${encodeURIComponent(c.campaignId)}">${c.status === 'PAYMENT_REJECTED' ? 'Upload corrected receipt' : 'Continue payment'}</a>`
    : c.status === 'DRAFT' ? `<a class="btn btn-primary btn-small" href="campaigns.html?edit=${encodeURIComponent(c.campaignId)}">Edit draft</a>` : '';
  return `
    <article class="cs-card">
      <div class="cs-card-main">
        <div class="cs-card-title">
          <h2><a href="campaigns.html?id=${encodeURIComponent(c.campaignId)}">${escapeHtml(c.name || 'Untitled campaign')}</a></h2>
          <span class="cs-pill is-${CS_STATUS_TONE[c.status] || 'muted'}">${escapeHtml(CS_STATUS_LABEL[c.status] || c.status)}</span>
        </div>
        <p class="helper-text">${escapeHtml(goal ? goal.label : 'No goal yet')} · ${escapeHtml(csMoney(c.dailyRate))}/day · ${escapeHtml(days)}${c.startDate ? ' · starts ' + escapeHtml(c.startDate) : ''}</p>
        ${pay ? `<p class="helper-text">Payment ${escapeHtml(pay.reference)}: ${escapeHtml(pay.status)}</p>` : ''}
        <div class="cs-thumbs">${thumbs}</div>
      </div>
      <div class="cs-card-actions">
        ${primary}
        <a class="btn btn-outline btn-small" href="campaigns.html?id=${encodeURIComponent(c.campaignId)}">View</a>
      </div>
    </article>`;
}

/* ---------- the builder ---------- */

function emptyDraft() {
  return {
    campaignId: '', name: '', goal: '', subject: '', previewText: '', blocks: [], template: '',
    style: { background: '#ffffff', accent: '#332d63', padding: 'normal' },
    productIds: [], audience: '', audienceCategory: '', startDate: cs.cfg.today, days: 7, status: 'DRAFT'
  };
}

function openBuilder(existing) {
  showView('cs-builder');
  if (existing && ['COMPLETED', 'STOPPED', 'PAYMENT_REVIEW'].includes(existing.status)) {
    document.getElementById('cs-step-error').textContent = existing.status === 'PAYMENT_REVIEW'
      ? 'Your payment is being checked. You can edit the campaign once it has been verified.'
      : 'A finished campaign cannot be edited. Duplicate it to start a new one.';
  }
  cs.draft = existing ? JSON.parse(JSON.stringify({
    campaignId: existing.campaignId, name: existing.name, goal: existing.goal, subject: existing.subject,
    previewText: existing.previewText, blocks: existing.blocks || [], template: existing.template,
    style: existing.style, productIds: existing.productIds, audience: existing.audience,
    audienceCategory: existing.audienceCategory, startDate: existing.startDate || cs.cfg.today,
    days: existing.days || 7, status: existing.status, paidDays: existing.paidDays
  })) : emptyDraft();
  document.getElementById('cs-builder-heading').textContent = existing ? 'Edit campaign' : 'New campaign';
  document.getElementById('cs-crumb-name').textContent = existing ? (existing.name || 'Campaign') : 'New campaign';
  document.getElementById('cs-builder-state').textContent = existing && existing.status !== 'DRAFT'
    ? CS_STATUS_LABEL[existing.status] + ' - changes go to Mwakete for approval before they are sent' : 'Draft - not sent';
  cs.step = 0;
  cs.selected = -1;
  buildGoalCards();
  buildProductStep();
  buildAudienceStep();
  buildEditor();
  buildSchedule();
  wireBuilderButtons();
  showStep();
  renderSummary();
}

function wireBuilderButtons() {
  document.getElementById('cs-back-btn').onclick = () => { if (cs.step > 0) { cs.step--; showStep(); } };
  document.getElementById('cs-next-btn').onclick = onNext;
  document.getElementById('cs-save-btn').onclick = () => saveDraft({ quiet: false });
  document.getElementById('cs-preview-btn').onclick = onPreview;
  document.getElementById('cs-cancel-btn').onclick = () => {
    if (cs.dirty && !window.confirm('Leave without saving your changes?')) return;
    window.location.href = cs.draft.campaignId ? 'campaigns.html?id=' + encodeURIComponent(cs.draft.campaignId) : 'campaigns.html';
  };
  document.getElementById('cs-name').addEventListener('input', (e) => { cs.draft.name = e.target.value; changed(); });
  document.getElementById('cs-subject').addEventListener('input', (e) => { cs.draft.subject = e.target.value; changed(); });
  document.getElementById('cs-preview-text').addEventListener('input', (e) => { cs.draft.previewText = e.target.value; changed(); });
}

function changed() { cs.dirty = true; renderSummary(); }

function showStep() {
  const key = CS_STEPS[cs.step][0];
  document.querySelectorAll('.cs-step').forEach((el) => { el.hidden = el.dataset.step !== key; });
  document.getElementById('cs-steps').innerHTML = CS_STEPS.map(([k, label], i) =>
    `<li class="${i === cs.step ? 'is-current' : i < cs.step ? 'is-done' : ''}"${i === cs.step ? ' aria-current="step"' : ''}>
      <button type="button" data-goto="${i}" ${i > cs.step ? 'disabled' : ''}><span class="cs-step-num">${i < cs.step ? '✓' : i + 1}</span> ${escapeHtml(label)}</button></li>`).join('');
  document.querySelectorAll('#cs-steps [data-goto]').forEach((b) => b.addEventListener('click', () => { cs.step = Number(b.dataset.goto); showStep(); }));
  document.getElementById('cs-back-btn').hidden = cs.step === 0;
  const next = document.getElementById('cs-next-btn');
  const paid = cs.draft.status !== 'DRAFT' && !['AWAITING_PAYMENT', 'PAYMENT_REJECTED'].includes(cs.draft.status);
  next.textContent = key === 'review' ? (paid ? 'Save and send for approval' : cs.cfg.open ? 'Continue to payment' : 'Save draft') : 'Continue';
  document.getElementById('cs-step-error').textContent = '';
  document.querySelector('.cs-builder-body').classList.toggle('is-design', key === 'design');
  if (key === 'products') renderProducts();
  if (key === 'design') renderCanvas();
  if (key === 'schedule') renderSchedule();
  if (key === 'review') renderReview();
  const h = document.querySelector(`.cs-step[data-step="${key}"] h2`);
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
}

/** Client-side checks so a seller hears about a problem on the step it belongs to. The server checks again. */
function stepProblem(key) {
  const d = cs.draft;
  const goal = csGoal(d.goal);
  const htmlish = (s) => /[<>]/.test(String(s || ''));
  if (key === 'goal') {
    if (!goal) return 'Choose what you want the campaign to do.';
    if (!d.name.trim()) return 'Give the campaign a name, so you can find it later.';
  }
  if (key === 'products') {
    if (goal && goal.products === 'required' && !d.productIds.length) return 'Choose at least one product for this goal.';
    if (d.productIds.length > cs.cfg.maxProducts) return `Choose up to ${cs.cfg.maxProducts} products.`;
  }
  if (key === 'audience') {
    if (!d.audience) return 'Choose who receives it.';
    if (d.audience === 'CATEGORY_INTEREST' && !d.audienceCategory) return 'Choose the category.';
  }
  if (key === 'design') {
    if (!d.subject.trim()) return 'Add an email subject line - it is the first thing customers see.';
    if (!d.blocks.some((b) => (b.type === 'heading' || b.type === 'text') && String(b.text || '').trim())) return 'Add a heading or some text to the email.';
    if (htmlish(d.subject) || htmlish(d.previewText) || d.blocks.some((b) => htmlish(b.text))) return 'Please use plain text only - no < or > characters.';
  }
  if (key === 'schedule') {
    if (!d.startDate || d.startDate < cs.cfg.today) return 'Choose a start date from today on.';
    if (!(d.days >= 1 && d.days <= cs.cfg.maxDays)) return `Choose between 1 and ${cs.cfg.maxDays} days.`;
  }
  return '';
}

/** The message stands above the step, and Continue below it: bring it into view. */
function sayStepError(text) {
  const el = document.getElementById('cs-step-error');
  el.textContent = text;
  el.scrollIntoView({ block: 'center' });
}

async function onNext() {
  const key = CS_STEPS[cs.step][0];
  const problem = stepProblem(key);
  if (problem) { sayStepError(problem); return; }
  // The Continue button the seller pressed owns the 'Saving' dots while the
  // draft saves (1-3s on Apps Script), so the action visibly responds.
  const nextBtn = document.getElementById('cs-next-btn');
  const busyDone = setButtonBusy(nextBtn, 'Saving');
  const saved = await saveDraft({ quiet: true });
  busyDone();
  if (!saved) return;
  if (key !== 'review') {
    // Saved at every step, so nothing typed is lost between visits.
    cs.step++;
    showStep();
    return;
  }
  const paid = cs.draft.status !== 'DRAFT' && !['AWAITING_PAYMENT', 'PAYMENT_REJECTED'].includes(cs.draft.status);
  if (paid) { window.location.href = 'campaigns.html?id=' + encodeURIComponent(cs.draft.campaignId); return; }
  if (!cs.cfg.open) { sayStepError('Saved. ' + cs.cfg.closedReason); return; }
  window.location.href = 'campaigns.html?pay=' + encodeURIComponent(cs.draft.campaignId);
}

/** Saves the whole draft. A paid campaign asks before it goes back for approval. Returns true when saved. */
async function saveDraft(opts) {
  const errEl = document.getElementById('cs-step-error');
  errEl.textContent = '';
  const d = cs.draft;
  const body = {
    token: Auth.getToken(), campaignId: d.campaignId || undefined, name: d.name, goal: d.goal || '',
    subject: d.subject, previewText: d.previewText, blocks: d.blocks, style: d.style, template: d.template,
    productIds: d.productIds, audience: d.audience, audienceCategory: d.audienceCategory, startDate: d.startDate
  };
  if (d.status === 'DRAFT' || d.status === 'AWAITING_PAYMENT' || d.status === 'PAYMENT_REJECTED') body.days = d.days;
  // A quiet save is triggered by another button (Continue, Preview,
  // Estimate), which shows its OWN 'Saving' dots, so do not also light up
  // the Save button.
  const btn = document.getElementById('cs-save-btn');
  const busyDone = opts && opts.quiet ? function () {} : setButtonBusy(btn, 'Saving');
  let res = await Api.post('saveCampaignDraft', body);
  if (!res.ok && res.needsConfirmation) {
    if (!window.confirm(res.error)) { busyDone(); return false; }
    res = await Api.post('saveCampaignDraft', Object.assign(body, { confirmReapproval: true }));
  }
  busyDone();
  if (!res.ok) { sayStepError(res.error || 'Could not save. Please try again.'); return false; }
  cs.draft.campaignId = res.campaign.campaignId;
  cs.draft.status = res.campaign.status;
  cs.dirty = false;
  const known = cs.campaigns.findIndex((c) => c.campaignId === res.campaign.campaignId);
  if (known === -1) cs.campaigns.unshift(res.campaign); else cs.campaigns[known] = res.campaign;
  if (history.replaceState) history.replaceState(null, '', 'campaigns.html?edit=' + encodeURIComponent(res.campaign.campaignId));
  if (!opts.quiet) {
    errEl.textContent = '';
    document.getElementById('cs-builder-state').textContent = 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' - not sent';
  }
  return true;
}

/* ---------- step 1: goal ---------- */

function buildGoalCards() {
  const wrap = document.getElementById('cs-goals');
  wrap.innerHTML = cs.cfg.goals.map((g) => `
    <label class="cs-card-opt${g.comingSoon ? ' is-soon' : ''}">
      <input type="radio" name="cs-goal" value="${escapeAttr(g.id)}" ${cs.draft.goal === g.id ? 'checked' : ''} ${g.comingSoon ? 'disabled' : ''}>
      <span class="cs-card-opt-body">
        <strong>${escapeHtml(g.label)}</strong>
        ${g.comingSoon ? '<span class="cs-soon">Coming soon</span>' : ''}
        <span class="helper-text">${escapeHtml(g.comingSoon || g.explain)}</span>
        ${g.comingSoon ? '' : `<span class="cs-opt-meta">${g.products === 'required' ? 'Shows your products' : 'Products optional'} · ${escapeHtml((cs.cfg.templates.find((t) => t.id === g.template) || {}).label || '')} design</span>`}
      </span>
    </label>`).join('');
  wrap.querySelectorAll('input[name="cs-goal"]').forEach((r) => r.addEventListener('change', () => onGoal(r.value)));
  document.getElementById('cs-name').value = cs.draft.name;
}

function onGoal(id) {
  const g = csGoal(id);
  cs.draft.goal = id;
  if (g.audience && !cs.draft.audience) cs.draft.audience = g.audience;
  // A fresh campaign gets the goal's design; one already designed keeps it.
  if (!cs.draft.blocks.length) applyTemplate(g.template, true);
  if (!cs.draft.name) {
    cs.draft.name = g.label;
    document.getElementById('cs-name').value = g.label;
  }
  buildAudienceStep();
  changed();
}

/* ---------- step 2: products ---------- */

function buildProductStep() {
  const cats = Array.from(new Set(cs.products.map((p) => p.category))).sort();
  const sel = document.getElementById('cs-product-cat');
  sel.innerHTML = '<option value="">All categories</option>' + cats.map((c) => {
    const cat = cs.cfg.categories.find((x) => x.id === c);
    return `<option value="${escapeAttr(c)}">${escapeHtml(cat ? cat.label : c)}</option>`;
  }).join('');
  document.getElementById('cs-product-search').oninput = renderProducts;
  sel.onchange = renderProducts;
}

function renderProducts() {
  const g = csGoal(cs.draft.goal);
  document.getElementById('cs-products-help').textContent = (g && g.products === 'required'
    ? 'Choose 1 to ' + cs.cfg.maxProducts + ' products.' : 'Optional - up to ' + cs.cfg.maxProducts + ' products, or none to promote your store as a whole.')
    + ' An email shows at most ' + cs.cfg.maxProducts + '. Only your own active listings can be chosen.';
  const q = document.getElementById('cs-product-search').value.trim().toLowerCase();
  const cat = document.getElementById('cs-product-cat').value;
  const shown = cs.products.filter((p) => (!q || p.name.toLowerCase().includes(q)) && (!cat || p.category === cat));
  const grid = document.getElementById('cs-products');
  if (!cs.products.length) {
    grid.innerHTML = '<p class="helper-text">You have no active listings yet. <a href="products.html">Add a product</a> first, or promote your store without products.</p>';
  } else if (!shown.length) {
    grid.innerHTML = '<p class="helper-text">No products match.</p>';
  } else {
    grid.innerHTML = shown.map((p) => {
      const on = cs.draft.productIds.includes(p.productId);
      const full = !on && cs.draft.productIds.length >= cs.cfg.maxProducts;
      return `<label class="cs-product${on ? ' is-on' : ''}${full ? ' is-full' : ''}">
        <input type="checkbox" value="${escapeAttr(p.productId)}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''}>
        ${p.imageUrl ? `<img src="${escapeAttr(p.imageUrl)}" alt="" loading="lazy">` : '<span class="cs-product-noimg" aria-hidden="true">No photo</span>'}
        <span class="cs-product-name">${escapeHtml(p.name)}</span>
        ${p.listingType !== 'product' ? `<span class="helper-text">${escapeHtml(p.listingType === 'rental' ? 'Rental' : 'Service')}</span>` : ''}
      </label>`;
    }).join('');
    grid.querySelectorAll('input[type="checkbox"]').forEach((cb) => cb.addEventListener('change', () => {
      const ids = cs.draft.productIds.filter((x) => x !== cb.value);
      if (cb.checked) ids.push(cb.value);
      cs.draft.productIds = ids.slice(0, cs.cfg.maxProducts);
      renderProducts();
      changed();
    }));
  }
  const n = cs.draft.productIds.length;
  document.getElementById('cs-product-count').textContent = n
    ? `${n} of ${cs.cfg.maxProducts} chosen. They appear in this order in the Products and Product photo blocks.`
    : 'No products chosen.';
}

/* ---------- step 3: audience ---------- */

function buildAudienceStep() {
  const wrap = document.getElementById('cs-audiences');
  wrap.innerHTML = cs.cfg.audiences.map((a) => `
    <label class="cs-card-opt">
      <input type="radio" name="cs-audience" value="${escapeAttr(a.id)}" ${cs.draft.audience === a.id ? 'checked' : ''}>
      <span class="cs-card-opt-body"><strong>${escapeHtml(a.label)}</strong><span class="helper-text">${escapeHtml(a.explain)}</span></span>
    </label>`).join('');
  wrap.querySelectorAll('input').forEach((r) => r.addEventListener('change', () => {
    cs.draft.audience = r.value;
    document.getElementById('cs-category-field').hidden = r.value !== 'CATEGORY_INTEREST';
    document.getElementById('cs-reach').textContent = '';
    changed();
  }));
  const cat = document.getElementById('cs-audience-cat');
  cat.innerHTML = '<option value="">Choose a category</option>' + cs.cfg.categories.map((c) =>
    `<option value="${escapeAttr(c.id)}" ${cs.draft.audienceCategory === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('');
  cat.onchange = () => { cs.draft.audienceCategory = cat.value; changed(); };
  document.getElementById('cs-category-field').hidden = cs.draft.audience !== 'CATEGORY_INTEREST';
  document.getElementById('cs-reach-btn').onclick = onReach;
}

async function onReach() {
  const out = document.getElementById('cs-reach');
  const problem = stepProblem('audience');
  if (problem) { out.textContent = problem; return; }
  if (!(await saveDraft({ quiet: true }))) return;
  out.textContent = 'Counting…';
  const res = await Api.post('estimateCampaignReach', { token: Auth.getToken(), campaignId: cs.draft.campaignId });
  out.textContent = res.ok ? res.note : (res.error || 'Could not estimate right now.');
}

/* ---------- step 4: the editor ---------- */

function buildEditor() {
  const buttons = document.getElementById('cs-block-buttons');
  buttons.innerHTML = Object.keys(CS_BLOCK_LABEL).map((t) =>
    `<button type="button" class="cs-block-btn" draggable="true" data-add="${t}"><span class="cs-block-icon" aria-hidden="true">${CS_BLOCK_ICON[t]}</span>${escapeHtml(CS_BLOCK_LABEL[t])}</button>`).join('');
  buttons.querySelectorAll('[data-add]').forEach((b) => {
    b.addEventListener('click', () => addBlock(b.dataset.add, cs.selected >= 0 ? cs.selected + 1 : cs.draft.blocks.length));
    b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', 'add:' + b.dataset.add); e.dataTransfer.effectAllowed = 'copy'; });
  });
  const tpl = document.getElementById('cs-templates');
  tpl.innerHTML = cs.cfg.templates.map((t) =>
    `<button type="button" class="cs-template${cs.draft.template === t.id ? ' is-on' : ''}" data-template="${escapeAttr(t.id)}" aria-pressed="${cs.draft.template === t.id}">${escapeHtml(t.label)}</button>`).join('');
  tpl.querySelectorAll('[data-template]').forEach((b) => b.addEventListener('click', () => {
    if (cs.draft.blocks.length && !window.confirm('Use the ' + b.textContent + ' design? It replaces the blocks in your email.')) return;
    applyTemplate(b.dataset.template, false);
  }));
  document.querySelectorAll('[data-device]').forEach((b) => b.addEventListener('click', () => {
    cs.device = b.dataset.device;
    document.querySelectorAll('[data-device]').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    document.getElementById('cs-canvas').classList.toggle('is-mobile', cs.device === 'mobile');
  }));
  const email = document.getElementById('cs-email');
  email.addEventListener('dragover', (e) => { e.preventDefault(); email.classList.add('is-drop'); });
  email.addEventListener('dragleave', () => email.classList.remove('is-drop'));
  email.addEventListener('drop', onDrop);
  document.getElementById('cs-subject').value = cs.draft.subject;
  document.getElementById('cs-preview-text').value = cs.draft.previewText;
}

function applyTemplate(id, quiet) {
  const t = cs.cfg.templates.find((x) => x.id === id);
  if (!t) return;
  cs.draft.template = id;
  cs.draft.blocks = JSON.parse(JSON.stringify(t.blocks));
  cs.draft.style = Object.assign({}, t.style);
  if (!cs.draft.subject) {
    cs.draft.subject = t.label === 'Store Showcase' ? 'Visit {{storeName}} on Mwakete' : 'New at {{storeName}}';
    document.getElementById('cs-subject').value = cs.draft.subject;
  }
  cs.selected = -1;
  document.querySelectorAll('[data-template]').forEach((b) => { b.classList.toggle('is-on', b.dataset.template === id); b.setAttribute('aria-pressed', b.dataset.template === id ? 'true' : 'false'); });
  if (!quiet) renderCanvas();
  changed();
}

function newBlock(type) {
  return {
    heading: { type, text: 'Your headline', size: 24, align: 'left' },
    text: { type, text: 'Write your message here.', size: 16, align: 'left' },
    image: { type, productIndex: 0 },
    products: { type, layout: 'list' },
    button: { type, label: cs.cfg.ctaLabels[0], target: 'store' },
    divider: { type },
    spacer: { type, size: 16 }
  }[type];
}

function addBlock(type, at) {
  if (cs.draft.blocks.length >= cs.cfg.maxBlocks) { sayStepError(`Up to ${cs.cfg.maxBlocks} blocks.`); return; }
  cs.draft.blocks.splice(at, 0, newBlock(type));
  cs.selected = at;
  renderCanvas();
  changed();
  focusBlock(at);
}

function onDrop(e) {
  e.preventDefault();
  const email = document.getElementById('cs-email');
  email.classList.remove('is-drop');
  const data = e.dataTransfer.getData('text/plain');
  const blocks = Array.from(email.querySelectorAll('.cs-blk'));
  let at = blocks.length;
  for (let i = 0; i < blocks.length; i++) {
    const r = blocks[i].getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) { at = i; break; }
  }
  if (data.indexOf('add:') === 0) { addBlock(data.slice(4), at); return; }
  if (data.indexOf('move:') === 0) {
    const from = Number(data.slice(5));
    const [b] = cs.draft.blocks.splice(from, 1);
    cs.draft.blocks.splice(at > from ? at - 1 : at, 0, b);
    cs.selected = at > from ? at - 1 : at;
    renderCanvas();
    changed();
  }
}

function fillVars(s) {
  return String(s || '').replace(/\{\{\s*customerName\s*\}\}/g, 'Tera').replace(/\{\{\s*storeName\s*\}\}/g, cs.storeName);
}

/** The live email: the same layout the server sends, with selection and editing affordances. */
function renderCanvas(opts) {
  const d = cs.draft;
  const st = d.style;
  const email = document.getElementById('cs-email');
  const pad = { compact: 12, normal: 20, roomy: 28 }[st.padding] || 20;
  const chosen = d.productIds.map(csProduct).filter(Boolean);
  // Locked to the store colour (as the server sends it), whatever the campaign's saved style says.
  email.style.setProperty('--cs-bg', cs.brand.tint);
  email.style.setProperty('--cs-accent', cs.brand.accent);
  email.style.setProperty('--cs-fill', cs.brand.fill || cs.brand.accent);
  email.style.setProperty('--cs-on-fill', cs.brand.onFill || '#ffffff');
  email.style.setProperty('--cs-pad', pad + 'px');
  const productLine = (p) => `<div class="cs-prow">${p.imageUrl ? `<img src="${escapeAttr(p.imageUrl)}" alt="">` : '<span class="cs-noimg"></span>'}<span>${escapeHtml(p.name)}</span></div>`;
  const body = d.blocks.map((b, i) => {
    let inner = '';
    if (b.type === 'heading') inner = `<h3 style="font-size:${b.size}px;text-align:${b.align}">${escapeHtml(fillVars(b.text)) || '<em>Empty heading</em>'}</h3>`;
    if (b.type === 'text') inner = `<p style="font-size:${b.size}px;text-align:${b.align}">${escapeHtml(fillVars(b.text)).replace(/\n/g, '<br>') || '<em>Empty text</em>'}</p>`;
    if (b.type === 'image') {
      const p = chosen[b.productIndex];
      inner = p && p.imageUrl ? `<img class="cs-hero" src="${escapeAttr(p.imageUrl)}" alt="${escapeAttr(p.name)}">`
        : `<div class="cs-placeholder">${p ? 'This product has no photo' : 'Choose product ' + (b.productIndex + 1) + ' in step 2 to show its photo'}</div>`;
    }
    if (b.type === 'products') {
      inner = chosen.length ? (b.layout === 'grid'
        ? `<div class="cs-pgrid">${chosen.map((p) => `<div>${p.imageUrl ? `<img src="${escapeAttr(p.imageUrl)}" alt="">` : '<span class="cs-noimg"></span>'}<strong>${escapeHtml(p.name)}</strong></div>`).join('')}</div>`
        : chosen.map(productLine).join(''))
        : '<div class="cs-placeholder">Your chosen products appear here</div>';
    }
    if (b.type === 'button') inner = `<p class="cs-btnrow"><span class="cs-ebtn">${escapeHtml(b.label)}</span></p>`;
    if (b.type === 'divider') inner = '<hr>';
    if (b.type === 'spacer') inner = `<div style="height:${b.size}px"></div>`;
    const sel = i === cs.selected;
    return `<div class="cs-blk${sel ? ' is-sel' : ''}" data-i="${i}" tabindex="0" draggable="true" role="button" aria-pressed="${sel}" aria-label="${escapeAttr(CS_BLOCK_LABEL[b.type] + ' block ' + (i + 1) + ' - select to edit')}">
      ${inner}
      ${sel ? `<span class="cs-blk-tools">
        <button type="button" data-act="up" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-act="down" aria-label="Move down" ${i === d.blocks.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" data-act="del" aria-label="Delete block" class="is-del">✕</button></span>` : ''}
    </div>`;
  }).join('');
  email.innerHTML = `<div class="cs-ehead">${cs.brand.logoUrl ? `<img src="${escapeAttr(cs.brand.logoUrl)}" alt="">` : ''}<span>${escapeHtml(cs.storeName)}</span></div><div class="cs-ebody">${body || '<div class="cs-placeholder">Add blocks from the left, or pick a template.</div>'}</div>
    <div class="cs-efoot">Sent by Mwakete for ${escapeHtml(cs.storeName)}, because you asked for news from Mwakete. Stop these emails</div>`;
  email.querySelectorAll('.cs-blk').forEach((el) => {
    const i = Number(el.dataset.i);
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (act) { blockAction(i, act.dataset.act); return; }
      cs.selected = i;
      renderCanvas();
      renderProps();
    });
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cs.selected = i; renderCanvas(); renderProps(); focusBlock(i); }
      if (e.key === 'Delete' && cs.selected === i) blockAction(i, 'del');
    });
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', 'move:' + i); e.dataTransfer.effectAllowed = 'move'; });
  });
  if (!(opts && opts.keepProps)) renderProps();
}

function focusBlock(i) {
  const el = document.querySelector(`.cs-blk[data-i="${i}"]`);
  if (el) el.focus({ preventScroll: false });
}

function blockAction(i, act) {
  const b = cs.draft.blocks;
  if (act === 'up' && i > 0) { [b[i - 1], b[i]] = [b[i], b[i - 1]]; cs.selected = i - 1; }
  if (act === 'down' && i < b.length - 1) { [b[i + 1], b[i]] = [b[i], b[i + 1]]; cs.selected = i + 1; }
  if (act === 'del') { b.splice(i, 1); cs.selected = -1; }
  renderCanvas();
  changed();
  if (cs.selected >= 0) focusBlock(cs.selected);
}

function renderProps() {
  const box = document.getElementById('cs-props');
  const b = cs.draft.blocks[cs.selected];
  const st = cs.draft.style;
  const sel = (id, label, opts, value) => `<div class="field"><label for="${id}">${label}</label><select id="${id}">${opts.map(([v, t]) => `<option value="${escapeAttr(v)}" ${String(v) === String(value) ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}</select></div>`;
  let html = '';
  if (b) {
    html += `<p class="cs-props-kind">${escapeHtml(CS_BLOCK_LABEL[b.type])}</p>`;
    if (b.type === 'heading' || b.type === 'text') {
      html += `<div class="field"><label for="cs-p-text">${b.type === 'heading' ? 'Heading' : 'Text'}</label>
        <textarea id="cs-p-text" rows="${b.type === 'heading' ? 2 : 5}" maxlength="${b.type === 'heading' ? 80 : 600}">${escapeHtml(b.text)}</textarea>
        <p class="helper-text">Plain text. Add <button type="button" class="linklike" data-var="{{customerName}}">customer's first name</button> or <button type="button" class="linklike" data-var="{{storeName}}">your store name</button>.</p></div>`;
      html += sel('cs-p-size', 'Font size', (b.type === 'heading' ? cs.cfg.headingSizes : cs.cfg.textSizes).map((s) => [s, s + ' px']), b.size);
      html += sel('cs-p-align', 'Align', [['left', 'Left'], ['center', 'Centre']], b.align);
    }
    if (b.type === 'image') {
      const chosen = cs.draft.productIds.map(csProduct).filter(Boolean);
      html += sel('cs-p-product', 'Photo of', [0, 1, 2, 3].map((n) => [n, chosen[n] ? chosen[n].name : 'Product ' + (n + 1) + ' (not chosen)']), b.productIndex);
      html += '<p class="helper-text">Only your own product photos can be used, so every picture matches what you sell.</p>';
    }
    if (b.type === 'products') html += sel('cs-p-layout', 'Layout', [['list', 'List'], ['grid', 'Grid']], b.layout);
    if (b.type === 'button') {
      html += sel('cs-p-label', 'Button words', cs.cfg.ctaLabels.map((l) => [l, l]), b.label);
      html += sel('cs-p-target', 'Opens', [['store', 'Your store'], ['product', 'Your first chosen product']], b.target);
    }
    if (b.type === 'spacer') html += sel('cs-p-space', 'Height', cs.cfg.spacerSizes.map((s) => [s, s + ' px']), b.size);
    if (b.type === 'divider') html += '<p class="helper-text">A thin line between sections.</p>';
  } else {
    html += '<p class="helper-text">Select a block in the email to edit it.</p>';
  }
  html += `<h4>Email style</h4><p class="cs-props-label">Colours</p>
    <p class="cs-brand-lock"><span class="cs-swatch is-on" style="background:${escapeAttr(cs.brand.fill || cs.brand.accent)}" aria-hidden="true"></span>
      ${cs.brand.source === 'store' ? 'Your store colour, so customers know it is you.' : 'Mwakete purple until you pick your store colour.'}
      <a href="campaigns.html">${cs.brand.source === 'store' ? 'Change it on My Campaigns' : 'Pick it on My Campaigns'}</a></p>
    ${sel('cs-p-pad', 'Padding', cs.cfg.paddings.map((p) => [p, p.charAt(0).toUpperCase() + p.slice(1)]), st.padding)}`;
  box.innerHTML = html;

  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  const upd = (fn) => { fn(); renderCanvasKeepProps(); changed(); };
  on('cs-p-text', 'input', (e) => upd(() => { b.text = e.target.value; }));
  on('cs-p-size', 'change', (e) => upd(() => { b.size = Number(e.target.value); }));
  on('cs-p-align', 'change', (e) => upd(() => { b.align = e.target.value; }));
  on('cs-p-product', 'change', (e) => upd(() => { b.productIndex = Number(e.target.value); }));
  on('cs-p-layout', 'change', (e) => upd(() => { b.layout = e.target.value; }));
  on('cs-p-label', 'change', (e) => upd(() => { b.label = e.target.value; }));
  on('cs-p-target', 'change', (e) => upd(() => { b.target = e.target.value; }));
  on('cs-p-space', 'change', (e) => upd(() => { b.size = Number(e.target.value); }));
  on('cs-p-pad', 'change', (e) => upd(() => { st.padding = e.target.value; }));
  box.querySelectorAll('[data-var]').forEach((v) => v.addEventListener('click', () => {
    const ta = document.getElementById('cs-p-text');
    const pos = ta.selectionStart || ta.value.length;
    ta.value = ta.value.slice(0, pos) + v.dataset.var + ta.value.slice(pos);
    b.text = ta.value;
    renderCanvasKeepProps();
    changed();
    ta.focus();
  }));
}

/** Re-renders the email without rebuilding the properties panel (keeps the cursor in the text box). */
function renderCanvasKeepProps() { renderCanvas({ keepProps: true }); }

/* ---------- step 5: schedule ---------- */

function buildSchedule() {
  const start = document.getElementById('cs-start');
  const days = document.getElementById('cs-days');
  start.min = cs.cfg.today;
  start.value = cs.draft.startDate;
  days.max = cs.cfg.maxDays;
  days.value = cs.draft.days;
  start.oninput = () => { cs.draft.startDate = start.value; renderSchedule(); changed(); };
  days.oninput = () => { cs.draft.days = parseInt(days.value, 10) || 0; renderSchedule(); changed(); };
  document.getElementById('cs-billing-rule').textContent = cs.cfg.billingRule;
}

function renderSchedule() {
  const paid = !['DRAFT', 'AWAITING_PAYMENT', 'PAYMENT_REJECTED'].includes(cs.draft.status);
  const days = document.getElementById('cs-days');
  days.disabled = paid;
  const d = cs.draft.days;
  document.getElementById('cs-price-calc').innerHTML = paid
    ? `This campaign is paid for ${escapeHtml(String(cs.draft.paidDays || d))} days. To add days, use <strong>Extend</strong> on the campaign page.`
    : `<strong>${d || 0} active day${d === 1 ? '' : 's'} × ${escapeHtml(csMoney(cs.cfg.dailyRate))} = ${escapeHtml(csMoney((d || 0) * cs.cfg.dailyRate))}</strong>, paid before it starts.`;
}

/* ---------- step 6: review ---------- */

function renderReview() {
  const d = cs.draft;
  const goal = csGoal(d.goal);
  const aud = cs.cfg.audiences.find((a) => a.id === d.audience);
  const cat = cs.cfg.categories.find((c) => c.id === d.audienceCategory);
  const tpl = cs.cfg.templates.find((t) => t.id === d.template);
  const names = d.productIds.map(csProduct).filter(Boolean).map((p) => p.name);
  const rows = [
    ['Name', d.name], ['Goal', goal ? goal.label : '-'], ['Products', names.length ? names.join(', ') : 'None - your store as a whole'],
    ['Who receives it', aud ? aud.label + (d.audience === 'CATEGORY_INTEREST' && cat ? ' (' + cat.label + ')' : '') : '-'],
    ['Design', tpl ? tpl.label : 'Custom'], ['Subject line', fillVars(d.subject)],
    ['Start', d.startDate + ' (after payment is verified and the campaign approved)'], ['Active days', String(d.days)],
    ['Daily price', csMoney(cs.cfg.dailyRate)], ['Estimated total', csMoney(d.days * cs.cfg.dailyRate)],
    ['Payment', CS_STATUS_LABEL[d.status] || d.status]
  ];
  document.getElementById('cs-review').innerHTML = rows.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')
    + `<div class="cs-review-preview"><dt>Email</dt><dd><button type="button" class="btn btn-outline btn-small" id="cs-review-preview">See it as customers will</button></dd></div>`;
  document.getElementById('cs-review-preview').onclick = onPreview;
  const missing = CS_STEPS.map(([k]) => stepProblem(k)).filter(Boolean);
  document.getElementById('cs-review-missing').textContent = missing.length ? 'Still to do: ' + missing.join(' ') : '';
  document.getElementById('cs-refund-policy').textContent = cs.cfg.refundPolicy + ' ' + cs.cfg.billingRule;
}

/* ---------- the live summary ---------- */

/** Same wording as the server's scDescribe, rebuilt on every change. */
function describe(d) {
  const goal = csGoal(d.goal);
  const n = d.productIds.length;
  const cat = cs.cfg.categories.find((c) => c.id === d.audienceCategory);
  const aud = { ALL_OPTED_IN: 'everyone who asked Mwakete for news', STORE_CUSTOMERS: 'your previous customers who asked for news',
    CATEGORY_INTEREST: 'customers who asked for news and buy in ' + (cat ? cat.label : 'a category') }[d.audience] || 'customers you have not chosen yet';
  const tpl = (cs.cfg.templates.find((t) => t.id === d.template) || {}).label;
  const days = Number(d.days) || 0;
  const what = n ? `promotes ${n} selected product${n === 1 ? '' : 's'} from your store` : 'promotes your store';
  const when = ['DRAFT', 'AWAITING_PAYMENT'].includes(d.status) ? 'begins after payment is verified and the campaign is approved'
    : d.status === 'PAYMENT_REJECTED' ? 'begins once a corrected payment is verified'
    : 'goes back to Mwakete for approval after these changes';
  return `Your campaign ${what} to ${aud}${goal ? ' (' + goal.label.toLowerCase() + ')' : ''}${tpl ? ', using the ' + tpl + ' design' : ''}. ` +
    `It ${when}, for ${days} active day${days === 1 ? '' : 's'} at ${csMoney(cs.cfg.dailyRate)} per day - an estimated total of ${csMoney(days * cs.cfg.dailyRate)}. ` +
    'Each customer receives it at most once.';
}

function renderSummary() {
  const d = cs.draft;
  if (!d) return;
  document.getElementById('cs-description').textContent = describe(d);
  document.getElementById('cs-sum-price').textContent = csMoney(cs.cfg.dailyRate) + ' per day';
  document.getElementById('cs-sum-days').textContent = String(d.days || 0);
  document.getElementById('cs-sum-total').textContent = csMoney((d.days || 0) * cs.cfg.dailyRate);
}

/* ---------- preview (the server's own rendering) ---------- */

function wireDialog() {
  document.getElementById('cs-preview-close').addEventListener('click', () => document.getElementById('cs-preview-dialog').close());
  document.querySelectorAll('[data-pdevice]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-pdevice]').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    document.getElementById('cs-preview-frame').classList.toggle('is-mobile', b.dataset.pdevice === 'mobile');
  }));
}

async function onPreview() {
  if (cs.draft && cs.dirty || (cs.draft && !cs.draft.campaignId)) {
    if (!(await saveDraft({ quiet: true }))) return;
  }
  showPreview(cs.draft.campaignId);
}

async function showPreview(campaignId) {
  const res = await Api.post('previewSellerCampaign', { token: Auth.getToken(), campaignId });
  if (!res.ok) { window.alert(res.error || 'Could not load the preview.'); return; }
  document.getElementById('cs-preview-subject').textContent = 'Subject: ' + res.subject + (res.previewText ? ' - ' + res.previewText : '');
  document.getElementById('cs-preview-frame').srcdoc = res.html;
  const dlg = document.getElementById('cs-preview-dialog');
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
}

/* ---------- payment ---------- */

async function openPay(campaignId) {
  showView('cs-pay');
  const c = cs.campaigns.find((x) => x.campaignId === campaignId);
  if (!c) { document.getElementById('cs-pay-error').textContent = 'Campaign not found.'; return; }
  document.getElementById('cs-pay-crumb').textContent = c.name;
  const errEl = document.getElementById('cs-pay-error');
  let payment, instructions, thanks;
  if (['DRAFT', 'AWAITING_PAYMENT', 'PAYMENT_REJECTED', 'PAYMENT_REVIEW'].includes(c.status)) {
    const res = await Api.post('startCampaignPayment', { token: Auth.getToken(), campaignId });
    if (!res.ok) { errEl.textContent = res.error; document.getElementById('cs-upload-btn').hidden = true; return; }
    payment = res.payment; instructions = res.instructions; thanks = res.thanks;
  } else {
    const res = await Api.post('getCampaignDetail', { token: Auth.getToken(), campaignId });
    if (!res.ok) { errEl.textContent = res.error; return; }
    payment = (res.payments || []).find((p) => ['Awaiting payment', 'Rejected', 'Under review'].includes(p.status));
    instructions = res.instructions; thanks = res.thanksBefore;
    if (!payment) { errEl.textContent = 'There is no payment waiting for this campaign.'; document.getElementById('cs-upload-btn').hidden = true; return; }
  }
  document.getElementById('cs-thanks').textContent = thanks;
  document.getElementById('cs-pay-amount').textContent = csMoney(payment.amount);
  document.getElementById('cs-pay-ref').textContent = payment.reference;
  document.getElementById('cs-pay-bank').textContent = instructions.bank;
  document.getElementById('cs-pay-name').textContent = instructions.accountName;
  document.getElementById('cs-pay-number').textContent = instructions.accountNumber;
  document.getElementById('cs-pay-calc').textContent = `${payment.days} active day${payment.days === 1 ? '' : 's'} × ${csMoney(cs.cfg.dailyRate)} = ${csMoney(payment.amount)}` +
    (payment.kind === 'extension' ? ' (extra days)' : '');
  document.getElementById('cs-pay-refund').textContent = cs.cfg.refundPolicy;
  if (payment.status === 'Rejected' && payment.note) errEl.textContent = 'Your last receipt could not be accepted: ' + payment.note;
  if (payment.status === 'Under review') showPaySubmitted('Your payment evidence was submitted and is waiting for Mwakete to verify it. We will email you when it is checked.');
  document.getElementById('cs-upload-btn').onclick = () => onUpload(payment);
}

function showPaySubmitted(msg) {
  const done = document.getElementById('cs-pay-done');
  done.textContent = 'Thank You for supporting this project! ' + msg;
  done.hidden = false;
  document.getElementById('cs-upload-btn').hidden = true;
  document.getElementById('cs-receipt').disabled = true;
}

function csReadAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function onUpload(payment) {
  const errEl = document.getElementById('cs-pay-error');
  errEl.textContent = '';
  const file = document.getElementById('cs-receipt').files[0];
  if (!file) { errEl.textContent = 'Choose the screenshot of your payment receipt first.'; return; }
  if (file.size > CS_MAX_UPLOAD_BYTES) { errEl.textContent = 'That image is too large (max 5MB).'; return; }
  const btn = document.getElementById('cs-upload-btn');
  const done = setButtonBusy(btn, 'Uploading');
  const res = await Api.post('submitCampaignPayment', { token: Auth.getToken(), paymentId: payment.paymentId, imageBase64: await csReadAsBase64(file), mimeType: file.type });
  done();
  if (!res.ok) { errEl.textContent = res.error || 'Could not upload. Please try again.'; return; }
  if (res.payment.status === 'Rejected') { errEl.textContent = res.message; return; }
  showPaySubmitted(res.message);
}

/* ---------- one campaign ---------- */

async function openDetail(campaignId) {
  showView('cs-detail');
  const res = await Api.post('getCampaignDetail', { token: Auth.getToken(), campaignId });
  const errEl = document.getElementById('cs-detail-error');
  if (!res.ok) { errEl.textContent = res.error || 'Campaign not found.'; return; }
  const c = res.campaign;
  document.getElementById('cs-detail-crumb').textContent = c.name || 'Campaign';
  document.getElementById('cs-detail-heading').textContent = c.name || 'Untitled campaign';
  const pill = document.getElementById('cs-detail-status');
  pill.textContent = CS_STATUS_LABEL[c.status] || c.status;
  pill.className = 'cs-pill is-' + (CS_STATUS_TONE[c.status] || 'muted');
  document.getElementById('cs-detail-desc').textContent = c.description;
  const thanks = document.getElementById('cs-detail-thanks');
  thanks.hidden = !res.thanks;
  thanks.textContent = res.thanks || '';
  const note = document.getElementById('cs-detail-note');
  note.hidden = !c.statusNote;
  note.textContent = c.statusNote ? (c.status === 'CHANGES_REQUESTED' ? 'Mwakete asked for a change: ' : c.status === 'PAYMENT_REJECTED' ? 'Payment not verified: ' : '') + c.statusNote : '';
  renderDetailActions(c);
  renderMetrics(res.metrics);
  renderMoney(res);
  // Saving at every step logs an edit each time; a run of them reads as one line.
  const rows = [];
  res.history.forEach((h) => {
    const last = rows[rows.length - 1];
    if (last && last.action === 'edit' && h.action === 'edit' && last.by === h.by && !h.note) { last.times++; last.at = h.at; return; }
    rows.push(Object.assign({ times: 1 }, h));
  });
  document.getElementById('cs-history').innerHTML = rows.reverse().map((h) =>
    `<li><time>${escapeHtml(new Date(h.at).toLocaleString())}</time> ${escapeHtml(historyText(h))}${h.times > 1 ? ' (' + h.times + ' saves)' : ''}${h.note ? ' - ' + escapeHtml(h.note) : ''} <span class="helper-text">(${escapeHtml(h.by)})</span></li>`).join('');
}

function historyText(h) {
  const words = {
    create: 'Created', edit: 'Edited', start_payment: 'Payment reference issued', submit_payment: 'Payment evidence submitted',
    payment_verified: 'Payment verified', payment_rejected: 'Payment not verified', approved: 'Approved by Mwakete',
    changes_requested: 'Changes requested', start: 'Started', pause: 'Paused', resume: 'Resumed', stop: 'Stopped',
    admin_pause: 'Paused by Mwakete', admin_stop: 'Stopped by Mwakete', exhausted: 'Paid days used up', complete: 'Completed',
    duplicate: 'Duplicated', start_extension: 'Extension requested', submit_extension_payment: 'Extension payment submitted',
    extension_payment_rejected: 'Extension payment not verified', refund: 'Refund recorded'
  };
  return words[h.action] || h.action;
}

function renderDetailActions(c) {
  const box = document.getElementById('cs-detail-actions');
  const a = [];
  const s = c.status;
  if (['AWAITING_PAYMENT', 'PAYMENT_REJECTED'].includes(s)) a.push(`<a class="btn btn-primary btn-small" href="campaigns.html?pay=${encodeURIComponent(c.campaignId)}">${s === 'PAYMENT_REJECTED' ? 'Upload corrected receipt' : 'Continue payment'}</a>`);
  if (s === 'DRAFT') a.push(`<a class="btn btn-primary btn-small" href="campaigns.html?edit=${encodeURIComponent(c.campaignId)}">Edit draft</a>`);
  if (['ACTIVE', 'SCHEDULED'].includes(s)) a.push('<button type="button" class="btn btn-outline btn-small" data-op="pause">Pause</button>');
  if (s === 'PAUSED') a.push('<button type="button" class="btn btn-primary btn-small" data-op="resume">Resume</button>');
  if (!['DRAFT', 'PAYMENT_REVIEW', 'COMPLETED', 'STOPPED'].includes(s)) a.push(`<a class="btn btn-outline btn-small" href="campaigns.html?edit=${encodeURIComponent(c.campaignId)}">Edit</a>`);
  a.push('<button type="button" class="btn btn-outline btn-small" data-op="preview">Preview</button>');
  a.push('<button type="button" class="btn btn-outline btn-small" data-op="duplicate">Duplicate</button>');
  if (!['COMPLETED', 'STOPPED'].includes(s)) a.push('<button type="button" class="btn btn-outline btn-small cs-danger" data-op="stop">Stop</button>');
  box.innerHTML = a.join('');
  box.querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => onDetailAction(c, b.dataset.op)));
  const ext = document.getElementById('cs-extend');
  ext.hidden = !['SCHEDULED', 'ACTIVE', 'PAUSED', 'EXHAUSTED', 'AWAITING_APPROVAL', 'CHANGES_REQUESTED'].includes(s);
  const days = document.getElementById('cs-extend-days');
  const calc = () => { const n = parseInt(days.value, 10) || 0; document.getElementById('cs-extend-calc').textContent = `${n} day${n === 1 ? '' : 's'} × ${csMoney(cs.cfg.dailyRate)} = ${csMoney(n * cs.cfg.dailyRate)}`; };
  days.oninput = calc;
  calc();
  document.getElementById('cs-extend-btn').onclick = async () => {
    const res = await Api.post('extendCampaign', { token: Auth.getToken(), campaignId: c.campaignId, days: parseInt(days.value, 10) });
    if (!res.ok) { document.getElementById('cs-detail-error').textContent = res.error; return; }
    const known = cs.campaigns.findIndex((x) => x.campaignId === c.campaignId);
    if (known !== -1) cs.campaigns[known] = res.campaign;
    window.location.href = 'campaigns.html?pay=' + encodeURIComponent(c.campaignId);
  };
}

async function onDetailAction(c, op) {
  const errEl = document.getElementById('cs-detail-error');
  errEl.textContent = '';
  if (op === 'preview') { showPreview(c.campaignId); return; }
  const body = { token: Auth.getToken(), campaignId: c.campaignId, op };
  if (op === 'stop') {
    if (!window.confirm('Stop this campaign? A stopped campaign cannot be restarted. Unused paid days can be refunded on request.')) return;
    body.confirm = true;
  }
  const res = await Api.post('campaignAction', body);
  if (!res.ok) { errEl.textContent = res.error || 'That did not work. Please try again.'; return; }
  if (op === 'duplicate') { window.location.href = 'campaigns.html?edit=' + encodeURIComponent(res.campaign.campaignId); return; }
  const known = cs.campaigns.findIndex((x) => x.campaignId === c.campaignId);
  if (known !== -1) cs.campaigns[known] = res.campaign;
  openDetail(c.campaignId);
}

function renderMetrics(m) {
  const tile = (label, value, sub) => `<div class="cs-metric"><span class="cs-metric-value">${escapeHtml(String(value))}</span><span class="cs-metric-label">${escapeHtml(label)}</span>${sub ? `<span class="helper-text">${escapeHtml(sub)}</span>` : ''}</div>`;
  document.getElementById('cs-metrics').innerHTML = [
    tile('Emails sent', m.sent), tile('Clicks', m.clicks), tile('Click rate', m.clickRate == null ? '-' : m.clickRate + '%'),
    tile('Orders after the email', m.conversions, m.attributionDays ? 'within ' + m.attributionDays + ' days, at your store' : ''),
    tile('Spent', csMoney(m.spent)), tile('Paid days left', m.remainingDays)
  ].join('');
  const tl = document.getElementById('cs-timeline');
  if (m.timeline && m.timeline.length) {
    const max = Math.max(1, ...m.timeline.map((d) => Math.max(d.sent, d.clicks)));
    tl.innerHTML = '<p class="cs-props-label">By day (Kiribati time)</p><div class="cs-bars" role="img" aria-label="Emails sent and clicks by day">' +
      m.timeline.map((d) => `<div class="cs-bar-day" title="${escapeAttr(d.day + ': ' + d.sent + ' sent, ' + d.clicks + ' clicks')}">
        <span class="cs-bar is-sent" style="height:${Math.round((d.sent / max) * 100)}%"></span>
        <span class="cs-bar is-click" style="height:${Math.round((d.clicks / max) * 100)}%"></span>
        <span class="cs-bar-label">${escapeHtml(d.day.slice(5))}</span></div>`).join('') +
      '</div><p class="helper-text"><span class="cs-key is-sent"></span> sent <span class="cs-key is-click"></span> clicks</p>';
  } else {
    tl.innerHTML = '';
  }
  document.getElementById('cs-metrics-note').textContent = 'Not measured: ' + m.unavailable.join('; ') + '.';
}

function renderMoney(res) {
  document.getElementById('cs-payments').innerHTML = res.payments.length ? '<table class="cs-table"><thead><tr><th>Reference</th><th>For</th><th>Amount</th><th>Status</th></tr></thead><tbody>' +
    res.payments.map((p) => `<tr><td class="cs-mono">${escapeHtml(p.reference)}</td><td>${p.days} day${p.days === 1 ? '' : 's'}${p.kind === 'extension' ? ' (extension)' : ''}</td>
      <td>${escapeHtml(csMoney(p.amount))}</td><td>${escapeHtml(p.status)}${p.note ? '<br><span class="helper-text">' + escapeHtml(p.note) + '</span>' : ''}
      ${['Awaiting payment', 'Rejected'].includes(p.status) ? `<br><a href="campaigns.html?pay=${encodeURIComponent(p.campaignId)}">Pay / upload receipt</a>` : ''}</td></tr>`).join('') +
    '</tbody></table>' : '<p class="helper-text">No payments yet.</p>';
  const word = { PAYMENT_VERIFIED: 'Payment verified', DAY_CHARGE: 'Active day', REFUND: 'Refund', ADJUSTMENT: 'Adjustment' };
  document.getElementById('cs-ledger').innerHTML = res.ledger.length ? '<table class="cs-table"><thead><tr><th>Date</th><th>Entry</th><th>Days</th><th>Amount</th></tr></thead><tbody>' +
    res.ledger.slice().reverse().map((l) => `<tr><td>${escapeHtml(l.day || new Date(l.at).toLocaleDateString())}</td><td>${escapeHtml(word[l.type] || l.type)}${l.reference ? ' ' + escapeHtml(l.reference) : ''}</td>
      <td>${l.days > 0 ? '+' : ''}${l.days}</td><td>${l.amount > 0 ? '+' : ''}${escapeHtml(csMoney(l.amount))}</td></tr>`).join('') +
    '</tbody></table>' : '';
}
