// Clear835 main client controller — 100% offline, zero fetch/XHR, zero cookies.

import { parseX12File } from './x12-parser.mjs';
import { reconcileBatch } from './reconcile.mjs';
import { buildTriageQueue, filterTriageRows } from './triage.mjs';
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

const cfg = window.CLEAR835_CHECKOUT_CONFIG || {
  launchPhase: 'free_preview',
  supportEmail: 'support@deepfundai.com',
  plannedLifetimePricing: { soloLifetimeUsd: 19.9, clinicLifetimeUsd: 29.0, checkoutEnabled: false },
  legalDisclaimer: '100% Client-Side Generic X12 Format Parser · Zero Upload · Not a HIPAA Business Associate / No BAA or Medical/Legal Advice.'
};

const state = {
  files: [], // { name, parsed }
  activeTab: 'reconcile',
  includeCo45: false,
  actionableOnly: false,
  codeQuery: '',
  codeKind: 'ALL',
  batch: null,
  triage: null
};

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

function loadEntries(entries, { replace = true } = {}) {
  const next = entries.map((e) => ({ name: e.name, parsed: parseX12File(e.text, e.name) }));
  state.files = replace ? next : [...state.files, ...next];
  recomputeAndRender();
}

async function handleFileList(fileList) {
  const arr = Array.from(fileList || []);
  if (!arr.length) return;
  const loaded = [];
  for (const file of arr) {
    const text = await file.text();
    loaded.push({ name: file.name, text });
  }
  loadEntries(loaded, { replace: false });
}

function openModal(el) { el.hidden = false; }
function closeModal(el) { el.hidden = true; }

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

  const p = cfg.plannedLifetimePricing;
  dom.pricingModalBody.innerHTML = `
    <p><strong>Clear835 Free Preview:</strong> Full offline PLB/EFT reconciliation, CARC/RARC denial triage, and QuickBooks CSV exports are open now in your browser at $0. One-time lifetime license checkout is opening soon.</p>
    <div class="plan-grid">
      <div class="plan-box">
        <strong>Solo Lifetime</strong>
        <div class="plan-price">$${p.soloLifetimeUsd.toFixed(2)}</div>
        <span class="sub-note">One-time payment · No subscription</span>
        <ul class="plan-list">
          <li>100% offline X12 835/837 workbench</li>
          <li>Exact-cent PLB/EFT reconciliation</li>
          <li>QuickBooks &amp; Denials Appeal CSV</li>
        </ul>
      </div>
      <div class="plan-box is-featured">
        <strong>Clinic Lifetime</strong>
        <div class="plan-price">$${p.clinicLifetimeUsd.toFixed(2)}</div>
        <span class="sub-note">One-time payment · Multi-file batch merge</span>
        <ul class="plan-list">
          <li>Unlimited multi-ERA batch merging</li>
          <li>Clean single &amp; batch EOB print packs</li>
          <li>Multi-workstation clinic license</li>
        </ul>
      </div>
    </div>
    <button class="btn-primary" type="button" disabled>Free Preview Open Now · One-Time Lifetime Checkout Opening Soon</button>
    <p class="sub-note">${esc(p.competitorAnchorNote || '')} Support: ${esc(cfg.supportEmail)}</p>`;
}

function triggerPrint(claimIndex = null) {
  if (!state.batch || state.batch.remitCount === 0) return;
  dom.printSheet.innerHTML = renderPrintEobHtml(state.batch, {
    claimIndex,
    legalDisclaimer: cfg.legalDisclaimer
  });
  window.print();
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
    loadEntries([{ name: sample.fileName, text: sample.content }], { replace: true });
    if (sample.id === 'high-denials-mix') setTab('denials');
    else setTab('reconcile');
  });

  dom.loadAllSamplesBtn.addEventListener('click', () => {
    loadEntries(SYNTHETIC_SAMPLES.map((s) => ({ name: s.fileName, text: s.content })), { replace: true });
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
    const csv = buildQuickBooksCsv(state.batch);
    downloadTextBlob(csv, 'clear835-quickbooks-reconciliation.csv', 'text/csv;charset=utf-8');
  });

  dom.exportDenialsBtn.addEventListener('click', () => {
    if (!state.triage) return;
    const rows = filterTriageRows(state.triage, {
      includeCo45: state.includeCo45,
      actionableOnly: state.actionableOnly
    });
    const csv = buildDenialsCsv(rows);
    downloadTextBlob(csv, 'clear835-denials-appeal-queue.csv', 'text/csv;charset=utf-8');
  });

  dom.printBatchBtn.addEventListener('click', () => triggerPrint(null));
  dom.panelClaims.addEventListener('click', (e) => {
    const btn = e.target.closest('.print-claim-btn');
    if (!btn) return;
    triggerPrint(Number(btn.dataset.claimIdx));
  });

  dom.offlineProofBtn.addEventListener('click', () => { renderModals(); openModal(dom.offlineModal); });
  dom.pricingBtn.addEventListener('click', () => { renderModals(); openModal(dom.pricingModal); });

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
  const params = new URLSearchParams(window.location.search);
  const reqSample = (params.get('sample') || '').trim().toLowerCase();
  const reqTab = (params.get('tab') || '').trim().toLowerCase();
  const reqCode = (params.get('code') || '').trim();

  if (reqSample === 'all') {
    loadEntries(SYNTHETIC_SAMPLES.map((s) => ({ name: s.fileName, text: s.content })), { replace: true });
  } else {
    const matchedSample = SYNTHETIC_SAMPLES.find((s) => s.id === reqSample) || SYNTHETIC_SAMPLES[1];
    loadEntries([{ name: matchedSample.fileName, text: matchedSample.content }], { replace: true });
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
}

init();
