// Clear835 main client controller — 100% offline, zero fetch/XHR, zero cookies.

import { parseX12File } from './x12-parser.mjs';
import { reconcileBatch } from './reconcile.mjs';
import { buildTriageQueue, filterTriageRows } from './triage.mjs';
import { buildRedactedAppealChecklist } from './appeal-checklist.mjs';
import { formatUsd } from './cents.mjs';
import { buildQuickBooksCsv, buildDenialsCsv } from './exporters.mjs';
import { SYNTHETIC_SAMPLES } from './samples.mjs';
import { searchCodeDirectory } from './carc-rarc.mjs';
import { renderPrintEobHtml } from './print-eob.mjs';
import {
  esc,
  renderAlertsHtml,
  renderReconcileHeaderHtml,
  renderReconcilePanelHtml,
  renderDenialsPanelHtml,
  renderClaimsPanelHtml,
  renderCodeLookupPanelHtml
} from './ui-render.mjs';
import {
  resolveAttribution, buildAttributedCheckoutUrl, verifyOfflineLicenseToken,
  loadVerifiedStoredLicense, saveStoredLicenseToken, clearStoredLicenseToken,
  consumeUnlockHashAndVerify
} from './offline-license.mjs';
import {
  isClear835CheckoutEnabled, getMaxFreeFiles, getMaxFreeClaims, countRealFiles,
  evaluateClear835IntakeGate, evaluateClear835BatchPrintGate, evaluateClear835CsvExportGate
} from './license-gate.mjs';

const cfg = window.CLEAR835_CHECKOUT_CONFIG || {
  launchPhase: 'free_tier',
  supportEmail: 'support@deepfundai.com',
  checkoutEnabled: false,
  freeTier: { maxFilesPerSession: 1 },
  offlineLicense: {
    appId: 'clear835',
    storageKey: 'clear835_offline_license_v1',
    activationPortalUrl: 'https://activate.deepfundai.com/?app=clear835',
    allowedTiers: ['solo_biller', 'clinic_team'],
    publicKeyJwk: null
  },
  plannedLifetimePricing: { soloLifetimeUsd: 19.9, clinicLifetimeUsd: 29.0, checkoutEnabled: false },
  legalDisclaimer: '100% Client-Side Generic X12 Format Parser · Zero Upload · Not a HIPAA Business Associate / No BAA or Medical/Legal Advice.'
};

const state = {
  files: [], // { name, parsed, isSynthetic }
  activeTab: 'reconcile',
  includeCo45: false,
  actionableOnly: false,
  codeQuery: '',
  codeKind: 'ALL',
  batch: null,
  triage: null,
  attribution: { source: '', campaign: '' },
  license: { active: false, payload: null, reason: 'none' },
  gateNotice: ''
};

function getLicenseOpts() {
  const lic = cfg.offlineLicense || {};
  return {
    expectedApp: lic.appId || 'clear835',
    storageKey: lic.storageKey || 'clear835_offline_license_v1',
    allowedTiers: lic.allowedTiers || ['solo_biller', 'clinic_team'],
    publicKeyJwk: lic.publicKeyJwk || null
  };
}

function makeEl(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function formatPriceUsd(amount) {
  return `$${Number(amount || 0).toFixed(2)}`;
}

const dom = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  browseBtn: document.getElementById('browseBtn'),
  clearBtn: document.getElementById('clearBtn'),
  sampleButtons: document.getElementById('sampleButtons'),
  loadAllSamplesBtn: document.getElementById('loadAllSamplesBtn'),
  fileChips: document.getElementById('fileChips'),
  alertsContainer: document.getElementById('alertsContainer'),
  emptyState: document.getElementById('emptyState'),
  reconcileSection: document.getElementById('reconcileSection'),
  reconcileBanner: document.getElementById('reconcileBanner'),
  kpiGrid: document.getElementById('kpiGrid'),
  workbenchSection: document.getElementById('workbenchSection'),
  panelReconcile: document.getElementById('panelReconcile'),
  panelDenials: document.getElementById('panelDenials'),
  panelClaims: document.getElementById('panelClaims'),
  panelCodes: document.getElementById('panelCodes'),
  exportQbBtn: document.getElementById('exportQbBtn'),
  exportDenialsBtn: document.getElementById('exportDenialsBtn'),
  printBatchBtn: document.getElementById('printBatchBtn'),
  valueBarExport: document.getElementById('clear835ValueBarExport'),
  offlineProofBtn: document.getElementById('offlineProofBtn'),
  pricingBtn: document.getElementById('pricingBtn'),
  offlineModal: document.getElementById('offlineModal'),
  offlineModalBody: document.getElementById('offlineModalBody'),
  pricingModal: document.getElementById('pricingModal'),
  pricingModalBody: document.getElementById('pricingModalBody'),
  printSheet: document.getElementById('printSheet'),
  tabButtons: Array.from(document.querySelectorAll('.tab-btn'))
};

function downloadTextBlob(content, fileName, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function copyTextSafe(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = makeEl('textarea', { className: 'sr-only', readonly: 'readonly', text });
  document.body.appendChild(ta);
  ta.select();
  const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
  ta.remove();
  return Boolean(ok);
}

function renderValueBarNode(node, headline, detail) {
  if (!node) return;
  const checkoutOn = isClear835CheckoutEnabled(cfg);
  if (!checkoutOn || state.license.active) {
    node.hidden = true;
    while (node.firstChild) node.removeChild(node.firstChild);
    return;
  }
  const pricing = cfg.plannedLifetimePricing || {};
  const soloHref = buildAttributedCheckoutUrl(pricing.soloCheckoutUrl, state.attribution);
  const clinicHref = buildAttributedCheckoutUrl(pricing.clinicCheckoutUrl, state.attribution);
  if (!soloHref && !clinicHref) {
    node.hidden = true;
    while (node.firstChild) node.removeChild(node.firstChild);
    return;
  }
  while (node.firstChild) node.removeChild(node.firstChild);
  node.hidden = false;
  const actions = [];
  if (soloHref) {
    actions.push(makeEl('a', {
      className: 'btn-primary',
      href: soloHref,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: `Unlock Solo · ${formatPriceUsd(pricing.soloLifetimeUsd)} once`
    }));
  }
  if (clinicHref) {
    actions.push(makeEl('a', {
      className: 'btn-secondary',
      href: clinicHref,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: `Clinic Team · ${formatPriceUsd(pricing.clinicLifetimeUsd)} once`
    }));
  }
  node.appendChild(makeEl('div', { className: 'value-bar-copy' }, [
    makeEl('strong', { text: headline }),
    makeEl('span', { text: detail })
  ]));
  node.appendChild(makeEl('div', { className: 'value-bar-actions' }, actions));
}

function hydrateInlinePricing() {
  const pricing = cfg.plannedLifetimePricing || {};
  const soloBtn = document.getElementById('inlineBuySoloBtn');
  if (soloBtn && pricing.soloCheckoutUrl) {
    const href = buildAttributedCheckoutUrl(pricing.soloCheckoutUrl, state.attribution);
    if (href) soloBtn.setAttribute('href', href);
  }
  const clinicBtn = document.getElementById('inlineBuyClinicBtn');
  if (clinicBtn && pricing.clinicCheckoutUrl) {
    const href = buildAttributedCheckoutUrl(pricing.clinicCheckoutUrl, state.attribution);
    if (href) clinicBtn.setAttribute('href', href);
  }
}

function renderValueBars() {
  hydrateInlinePricing();
  if (!state.batch || !state.triage || state.batch.remitCount === 0) {
    renderValueBarNode(dom.valueBarExport, '', '');
    return;
  }
  const s = state.triage.stats;
  const t = state.batch.totals;
  const reconNote = t.matched
    ? `BPR02 reconciled to the cent ($0.00 variance)`
    : `BPR02 variance flagged (${formatUsd(t.varianceCents)})`;
  const detail = 'One-time offline license (vs. $228–$240/yr subscriptions) · Unlimited multi-file merging & batch EOB printing · 14-day full refund · 3-step unlock at activate.deepfundai.com.';
  const exportHeadline = s.actionableCount > 0
    ? `${reconNote} · Caught ${s.actionableCount} recoverable denial(s) worth ${formatUsd(s.actionableTotalCents)} locally in RAM.`
    : `${reconNote} across ${t.claimCount} claim(s) locally in RAM — unlock unlimited multi-file merging & batch EOB printing.`;
  renderValueBarNode(dom.valueBarExport, exportHeadline, detail);

  const denialsBar = document.getElementById('clear835ValueBarDenials');
  const denialsHeadline = s.actionableCount > 0
    ? `${s.actionableCount} actionable denial(s) totaling ${formatUsd(s.actionableTotalCents)} surfaced (CO-45 write-offs filtered out) — unlock multi-ERA merging & batch EOBs.`
    : `0 actionable denials in current remittance (${s.co45Count} CO-45 write-offs filtered) — unlock unlimited real multi-file ERA batches.`;
  renderValueBarNode(denialsBar, denialsHeadline, detail);
}

function recomputeAndRender() {
  const parsedList = state.files.map((f) => f.parsed);
  state.batch = reconcileBatch(parsedList);
  state.triage = buildTriageQueue(state.batch.allClaims);

  // File chips
  if (state.files.length === 0) {
    dom.fileChips.hidden = true;
    dom.fileChips.innerHTML = '';
  } else {
    dom.fileChips.hidden = false;
    dom.fileChips.innerHTML = state.files.map((f, i) => `
      <span class="file-chip">
        <span class="file-chip-name" title="${esc(f.name)}">${esc(f.name)}</span>
        <button class="file-chip-remove" data-remove-idx="${i}" type="button" aria-label="Remove ${esc(f.name)}">&times;</button>
      </span>`).join('');
  }

  // Warnings & 837 banners
  const alertsHtml = renderAlertsHtml(state.batch);
  dom.alertsContainer.hidden = !alertsHtml;
  dom.alertsContainer.innerHTML = alertsHtml;

  const has835 = state.batch.remitCount > 0;
  dom.emptyState.hidden = state.files.length > 0;
  dom.reconcileSection.hidden = !has835;
  dom.workbenchSection.hidden = !has835;

  if (!has835) return;

  const { statusClass, bannerHtml, kpiHtml } = renderReconcileHeaderHtml(state.batch);
  dom.reconcileBanner.className = `reconcile-banner ${statusClass}`;
  dom.reconcileBanner.innerHTML = bannerHtml;
  dom.kpiGrid.innerHTML = kpiHtml;

  dom.panelReconcile.innerHTML = renderReconcilePanelHtml(state.batch);
  const filteredRows = filterTriageRows(state.triage, {
    includeCo45: state.includeCo45,
    actionableOnly: state.actionableOnly
  });
  dom.panelDenials.innerHTML = renderDenialsPanelHtml(state.triage, filteredRows, {
    includeCo45: state.includeCo45,
    actionableOnly: state.actionableOnly
  });
  dom.panelClaims.innerHTML = renderClaimsPanelHtml(state.batch);

  const toggleCo45 = document.getElementById('toggleHideCo45');
  const toggleAct = document.getElementById('toggleActionableOnly');
  if (toggleCo45) {
    toggleCo45.addEventListener('change', () => {
      state.includeCo45 = !toggleCo45.checked;
      recomputeAndRender();
    });
  }
  if (toggleAct) {
    toggleAct.addEventListener('change', () => {
      state.actionableOnly = toggleAct.checked;
      recomputeAndRender();
    });
  }
  const copyAppealBtn = document.getElementById('copyAppealChecklistBtn');
  if (copyAppealBtn) {
    copyAppealBtn.addEventListener('click', async () => {
      const checklist = buildRedactedAppealChecklist(state.triage, state.batch);
      const statusEl = document.getElementById('copyAppealStatus');
      try {
        await copyTextSafe(checklist);
        if (statusEl) statusEl.textContent = 'Copied zero-PHI appeal checklist (0 patient names / 0 IDs / 0 claim #s).';
      } catch {
        if (statusEl) statusEl.textContent = 'Clipboard permission blocked; focus the window and retry.';
      }
    });
  }
  renderValueBars();
}

function renderCodePanel() {
  if (!dom.panelCodes) return;
  const entries = searchCodeDirectory(state.codeQuery, state.codeKind);
  dom.panelCodes.innerHTML = renderCodeLookupPanelHtml(entries, {
    query: state.codeQuery,
    kind: state.codeKind
  });
  const input = document.getElementById('codeSearchInput');
  if (input) {
    input.addEventListener('input', () => {
      const pos = input.selectionStart;
      state.codeQuery = input.value;
      renderCodePanel();
      const refreshed = document.getElementById('codeSearchInput');
      if (refreshed) {
        refreshed.focus();
        if (typeof pos === 'number') refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

function setTab(tabName) {
  state.activeTab = tabName;
  for (const btn of dom.tabButtons) {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  dom.panelReconcile.hidden = tabName !== 'reconcile';
  dom.panelDenials.hidden = tabName !== 'denials';
  dom.panelClaims.hidden = tabName !== 'claims';
  if (dom.panelCodes) dom.panelCodes.hidden = tabName !== 'codes';
  if (tabName === 'codes') renderCodePanel();
}

function loadEntries(entries, { replace = true, isSynthetic = false } = {}) {
  const next = entries.map((e) => ({ name: e.name, parsed: parseX12File(e.text, e.name), isSynthetic: Boolean(isSynthetic) }));
  state.files = replace ? next : [...state.files, ...next];
  recomputeAndRender();
}

async function handleFileList(fileList) {
  const arr = Array.from(fileList || []);
  if (!arr.length) return;
  const gate = evaluateClear835IntakeGate({
    checkoutEnabled: isClear835CheckoutEnabled(cfg),
    licenseActive: state.license.active,
    existingRealCount: countRealFiles(state.files),
    incomingRealCount: arr.length,
    maxFilesPerSession: getMaxFreeFiles(cfg)
  });
  const toLoad = gate.allowed ? arr : arr.slice(0, gate.acceptCount);
  if (toLoad.length > 0) {
    const loaded = [];
    for (const file of toLoad) {
      const text = await file.text();
      loaded.push({ name: file.name, text });
    }
    loadEntries(loaded, { replace: false, isSynthetic: false });
  }
  if (!gate.allowed) {
    state.gateNotice = gate.message;
    renderModals();
    openModal(dom.pricingModal);
  }
}

function openModal(el) { el.hidden = false; }
function closeModal(el) { el.hidden = true; }

function renderPricingModalBody() {
  const body = dom.pricingModalBody;
  while (body.firstChild) body.removeChild(body.firstChild);
  const checkoutOn = isClear835CheckoutEnabled(cfg);
  const pricing = cfg.plannedLifetimePricing || {};

  if (state.gateNotice) {
    body.appendChild(makeEl('div', { className: 'alert-card' }, [
      makeEl('strong', { text: 'Free-Tier Limit Reached' }),
      state.gateNotice
    ]));
  }

  if (!checkoutOn && !state.license.active) {
    body.appendChild(makeEl('p', {}, [
      makeEl('strong', { text: 'Clear835 Free Tier ($0): ' }),
      'Full offline X12 835/837 reconciliation, PLB/EFT verification, CARC/RARC denial triage, and QuickBooks CSV exports are open now inside your browser.'
    ]));
    body.appendChild(makeEl('div', { className: 'plan-box is-featured' }, [
      makeEl('strong', { text: 'Free Tier — Active Now' }),
      makeEl('div', { className: 'plan-price', text: '$0' }),
      makeEl('span', { className: 'sub-note', text: '100% browser-local · No account · No payment required' }),
      makeEl('ul', { className: 'plan-list' }, [
        makeEl('li', { text: "Offline X12 835 ERA & 837 batch parsing (connect-src 'none')" }),
        makeEl('li', { text: 'Exact-cent PLB/EFT reconciliation & multi-file batch merging' }),
        makeEl('li', { text: 'CARC/RARC denial triage, QuickBooks CSV & clean printable EOBs' })
      ])
    ]));
    body.appendChild(makeEl('button', { className: 'btn-primary', 'data-close': 'pricingModal', type: 'button', text: 'Continue in Free Tier ($0)' }));
    body.appendChild(makeEl('p', { className: 'sub-note', text: `Paid checkout is currently disabled — zero payment links or charges apply. Support: ${cfg.supportEmail}` }));
    return;
  }

  if (state.license.active) {
    body.appendChild(makeEl('div', { className: 'alert-card is-info' }, [
      makeEl('strong', { text: `Offline License Active (${state.license.payload.tier})` }),
      `Verified locally via ECDSA P-256 (${state.license.payload.ord}). Multi-file real EDI merging and batch EOB printing are unlocked.`
    ]));
  } else {
    body.appendChild(makeEl('p', {
      text: `Free tier includes all 4 synthetic zero-PHI demos plus 1 real EDI file (first ${getMaxFreeClaims(cfg)} claims exported to CSV). Unlock a one-time offline license for unlimited claims, multi-file merging, and batch EOB printing.`
    }));
  }

  if (checkoutOn) {
    const tiers = [
      {
        title: 'Solo Biller Lifetime',
        price: pricing.soloLifetimeUsd,
        url: pricing.soloCheckoutUrl,
        featured: false,
        items: ['Unlimited real .835/.837 multi-file merging', 'Batch printable EOB sheets & CSV exports', '100% offline ECDSA P-256 unlock']
      },
      {
        title: 'Clinic & Billing Team Lifetime',
        price: pricing.clinicLifetimeUsd,
        url: pricing.clinicCheckoutUrl,
        featured: true,
        items: ['Everything in Solo Biller Lifetime', 'Multi-seat offline desktop browser workflow', 'One-time purchase — no recurring fees']
      }
    ];
    const grid = makeEl('div', { className: 'plan-grid' });
    for (const t of tiers) {
      const boxChildren = [
        makeEl('strong', { text: t.title }),
        makeEl('div', { className: 'plan-price', text: `${formatPriceUsd(t.price)} once` }),
        makeEl('ul', { className: 'plan-list' }, t.items.map((txt) => makeEl('li', { text: txt })))
      ];
      const buyHref = buildAttributedCheckoutUrl(t.url, state.attribution);
      if (buyHref) {
        boxChildren.push(makeEl('a', {
          className: 'btn-primary',
          href: buyHref,
          target: '_blank',
          rel: 'noopener noreferrer',
          text: `Buy ${t.title}`
        }));
      }
      grid.appendChild(makeEl('div', { className: t.featured ? 'plan-box is-featured' : 'plan-box' }, boxChildren));
    }
    body.appendChild(grid);
  }

  const unlockInput = makeEl('input', {
    id: 'offlineLicenseInput',
    className: 'code-search-input',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'Paste signed offline code (V1....)'
  });
  const unlockStatus = makeEl('p', {
    id: 'offlineLicenseStatus',
    className: 'sub-note',
    text: state.license.active
      ? 'Offline license verified locally with zero network calls.'
      : 'Verified 100% locally via WebCrypto ECDSA P-256 under connect-src none.'
  });
  const unlockBtn = makeEl('button', { id: 'unlockOfflineBtn', className: 'btn-primary', type: 'button', text: 'Unlock Offline' });
  unlockBtn.addEventListener('click', async () => {
    const raw = unlockInput.value.trim();
    if (!raw) {
      unlockStatus.textContent = 'Paste your signed V1 offline license code first.';
      return;
    }
    const opts = getLicenseOpts();
    const res = await verifyOfflineLicenseToken(raw, opts);
    if (!res.ok) {
      unlockStatus.textContent = `Offline verification failed (${res.reason}).`;
      return;
    }
    saveStoredLicenseToken(opts.storageKey, res.token);
    state.license = { active: true, payload: res.payload, reason: 'ok' };
    state.gateNotice = '';
    if (dom.pricingBtn) dom.pricingBtn.textContent = 'Licensed · Offline';
    renderPricingModalBody();
    renderValueBars();
  });

  const barChildren = [unlockInput, unlockBtn];
  const portalUrl = cfg.offlineLicense?.activationPortalUrl;
  if (checkoutOn && portalUrl) {
    barChildren.push(makeEl('a', {
      className: 'btn-outline',
      href: portalUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: 'Exchange Creem Key'
    }));
  }
  if (state.license.active) {
    const removeBtn = makeEl('button', { id: 'clearOfflineLicenseBtn', className: 'btn-ghost', type: 'button', text: 'Remove License' });
    removeBtn.addEventListener('click', () => {
      clearStoredLicenseToken(getLicenseOpts().storageKey);
      state.license = { active: false, payload: null, reason: 'cleared' };
      if (dom.pricingBtn) dom.pricingBtn.textContent = 'Pricing · From $19.90';
      renderPricingModalBody();
      renderValueBars();
    });
    barChildren.push(removeBtn);
  }
  body.appendChild(makeEl('div', { className: 'plan-box' }, [
    makeEl('strong', { text: 'Offline License Unlock (Zero Network)' }),
    makeEl('div', { className: 'code-search-bar' }, barChildren),
    unlockStatus
  ]));
  body.appendChild(makeEl('p', { className: 'sub-note', text: `Support: ${cfg.supportEmail}` }));
}

function renderModals() {
  const extScripts = Array.from(document.scripts).filter((s) => s.src && !s.src.startsWith(location.origin)).length;
  dom.offlineModalBody.innerHTML = `
    <p><strong>Clear835 enforces <code>connect-src 'none'</code> in both HTTP <code>_headers</code> and HTML CSP meta.</strong></p>
    <ul class="proof-list">
      <li>Outbound network calls (<code>fetch</code>, <code>XHR</code>, <code>WebSocket</code>, <code>sendBeacon</code>): <strong>Blocked by browser CSP</strong>.</li>
      <li>Active cookies: <strong>${document.cookie ? 'Present' : '0 bytes (None)'}</strong> · External CDN scripts: <strong>${extScripts}</strong>.</li>
      <li>How to verify independently: open Browser DevTools &rarr; <strong>Network</strong> tab (or disconnect Wi-Fi) and drop any synthetic or local <code>.835</code> file. Zero bytes leave your machine.</li>
    </ul>
    <p class="legal-line">${esc(cfg.legalDisclaimer)}</p>`;
  renderPricingModalBody();
}

function triggerPrint(claimIndex = null) {
  if (!state.batch || state.batch.remitCount === 0) return;
  const gate = evaluateClear835BatchPrintGate({
    checkoutEnabled: isClear835CheckoutEnabled(cfg),
    licenseActive: state.license.active,
    realFileCount: countRealFiles(state.files),
    claimIndex
  });
  if (!gate.allowed) {
    state.gateNotice = gate.message;
    renderModals();
    openModal(dom.pricingModal);
    return;
  }
  dom.printSheet.innerHTML = renderPrintEobHtml(state.batch, {
    claimIndex,
    legalDisclaimer: cfg.legalDisclaimer
  });
  window.print();
}

async function initOfflineLicense() {
  const opts = getLicenseOpts();
  const fromHash = await consumeUnlockHashAndVerify(opts);
  if (fromHash.attempted) {
    if (fromHash.ok) {
      state.license = { active: true, payload: fromHash.payload, reason: 'ok' };
      state.gateNotice = '';
      if (dom.pricingBtn) dom.pricingBtn.textContent = 'Licensed · Offline';
      renderValueBars();
      return;
    }
    state.gateNotice = `Offline unlock link was rejected (${fromHash.reason}).`;
    renderModals();
    openModal(dom.pricingModal);
  }
  const stored = await loadVerifiedStoredLicense(opts);
  state.license = stored;
  if (stored.active && dom.pricingBtn) {
    dom.pricingBtn.textContent = 'Licensed · Offline';
  }
  renderValueBars();
}

function init() {
  dom.sampleButtons.innerHTML = SYNTHETIC_SAMPLES.map((s) =>
    `<button class="btn-sample" data-sample-id="${esc(s.id)}" type="button" title="${esc(s.summary)}">${esc(s.shortLabel)}</button>`
  ).join('');

  dom.sampleButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sample-id]');
    if (!btn) return;
    const sample = SYNTHETIC_SAMPLES.find((s) => s.id === btn.dataset.sampleId);
    if (!sample) return;
    loadEntries([{ name: sample.fileName, text: sample.content }], { replace: true, isSynthetic: true });
    if (sample.id === 'high-denials-mix') setTab('denials');
    else setTab('reconcile');
  });

  dom.loadAllSamplesBtn.addEventListener('click', () => {
    loadEntries(SYNTHETIC_SAMPLES.map((s) => ({ name: s.fileName, text: s.content })), { replace: true, isSynthetic: true });
    setTab('reconcile');
  });

  dom.browseBtn.addEventListener('click', () => dom.fileInput.click());
  dom.fileInput.addEventListener('change', () => {
    handleFileList(dom.fileInput.files);
    dom.fileInput.value = '';
  });

  dom.clearBtn.addEventListener('click', () => {
    state.files = [];
    recomputeAndRender();
  });

  dom.fileChips.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeIdx);
    if (Number.isInteger(idx) && idx >= 0 && idx < state.files.length) {
      state.files.splice(idx, 1);
      recomputeAndRender();
    }
  });

  dom.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dom.dropZone.classList.add('is-dragover'); });
  dom.dropZone.addEventListener('dragleave', () => dom.dropZone.classList.remove('is-dragover'));
  dom.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dom.dropZone.classList.remove('is-dragover');
    handleFileList(e.dataTransfer?.files);
  });

  for (const btn of dom.tabButtons) {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  }

  dom.exportQbBtn.addEventListener('click', () => {
    if (!state.batch || state.batch.remitCount === 0) return;
    const gate = evaluateClear835CsvExportGate({
      checkoutEnabled: isClear835CheckoutEnabled(cfg),
      licenseActive: state.license.active,
      realFileCount: countRealFiles(state.files),
      claimCount: (state.batch.allClaims || []).length,
      maxFilesPerSession: getMaxFreeFiles(cfg),
      maxClaimsPerExport: getMaxFreeClaims(cfg),
      exportKind: 'quickbooks_csv'
    });
    if (!gate.allowed) {
      state.gateNotice = gate.message;
      renderModals();
      openModal(dom.pricingModal);
      return;
    }
    const csv = buildQuickBooksCsv(state.batch, {
      maxClaims: gate.truncated ? gate.maxExportClaims : null
    });
    downloadTextBlob(csv, 'clear835-quickbooks-reconciliation.csv', 'text/csv;charset=utf-8');
    if (gate.truncated) {
      state.gateNotice = gate.message;
      renderModals();
      openModal(dom.pricingModal);
    }
  });

  dom.exportDenialsBtn.addEventListener('click', () => {
    if (!state.triage) return;
    const rows = filterTriageRows(state.triage, {
      includeCo45: state.includeCo45,
      actionableOnly: state.actionableOnly
    });
    const distinctClaims = new Set(rows.map((r) => `${r.fileName || ''}|${r.claimControl || ''}`)).size;
    const gate = evaluateClear835CsvExportGate({
      checkoutEnabled: isClear835CheckoutEnabled(cfg),
      licenseActive: state.license.active,
      realFileCount: countRealFiles(state.files),
      claimCount: distinctClaims,
      maxFilesPerSession: getMaxFreeFiles(cfg),
      maxClaimsPerExport: getMaxFreeClaims(cfg),
      exportKind: 'denials_csv'
    });
    if (!gate.allowed) {
      state.gateNotice = gate.message;
      renderModals();
      openModal(dom.pricingModal);
      return;
    }
    const csv = buildDenialsCsv(rows, {
      maxClaims: gate.truncated ? gate.maxExportClaims : null
    });
    downloadTextBlob(csv, 'clear835-denials-appeal-queue.csv', 'text/csv;charset=utf-8');
    if (gate.truncated) {
      state.gateNotice = gate.message;
      renderModals();
      openModal(dom.pricingModal);
    }
  });

  dom.printBatchBtn.addEventListener('click', () => triggerPrint(null));
  dom.panelClaims.addEventListener('click', (e) => {
    const btn = e.target.closest('.print-claim-btn');
    if (!btn) return;
    triggerPrint(Number(btn.dataset.claimIdx));
  });

  dom.offlineProofBtn.addEventListener('click', () => { renderModals(); openModal(dom.offlineModal); });
  dom.pricingBtn.addEventListener('click', () => { state.gateNotice = ''; renderModals(); openModal(dom.pricingModal); });
  const inlineUnlockBtn = document.getElementById('inlineUnlockModalBtn');
  if (inlineUnlockBtn) {
    inlineUnlockBtn.addEventListener('click', () => {
      state.gateNotice = '';
      renderModals();
      openModal(dom.pricingModal);
    });
  }

  for (const modal of [dom.offlineModal, dom.pricingModal]) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-close]')) closeModal(modal);
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(dom.offlineModal); closeModal(dom.pricingModal); }
  });

  if (dom.panelCodes) {
    dom.panelCodes.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-code-kind]');
      if (!btn) return;
      state.codeKind = btn.dataset.codeKind || 'ALL';
      renderCodePanel();
    });
  }

  dom.panelDenials.addEventListener('click', (e) => {
    const pill = e.target.closest('.cell-code .pill');
    if (!pill) return;
    state.codeQuery = pill.textContent.trim();
    state.codeKind = 'CARC';
    setTab('codes');
  });

  // Read optional in-memory query parameters (?sample=...&tab=...&code=...) with zero cookies/network.
  state.attribution = resolveAttribution(window.location.search, { storageKey: 'clear835_attr_v1' });
  const params = new URLSearchParams(window.location.search);
  const reqSample = (params.get('sample') || '').trim().toLowerCase();
  const reqTab = (params.get('tab') || '').trim().toLowerCase();
  const reqCode = (params.get('code') || '').trim();

  if (reqSample === 'all') {
    loadEntries(SYNTHETIC_SAMPLES.map((s) => ({ name: s.fileName, text: s.content })), { replace: true, isSynthetic: true });
  } else {
    const matchedSample = SYNTHETIC_SAMPLES.find((s) => s.id === reqSample) || SYNTHETIC_SAMPLES[1];
    loadEntries([{ name: matchedSample.fileName, text: matchedSample.content }], { replace: true, isSynthetic: true });
  }

  renderCodePanel();
  if (reqCode) {
    state.codeQuery = reqCode;
    state.codeKind = 'ALL';
    setTab('codes');
  } else if (['reconcile', 'denials', 'claims', 'codes'].includes(reqTab)) {
    setTab(reqTab);
  } else if (reqSample === 'high-denials-mix') {
    setTab('denials');
  }
  void initOfflineLicense();
}

init();
