// Pure HTML renderers for Clear835 reconciliation, PLB, denials triage, and claims views.

import { formatUsd } from './cents.mjs';
import { CLAIM_STATUS_CODES } from './carc-rarc.mjs';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderAlertsHtml(batch) {
  const parts = [];
  for (const w of batch.allWarnings || []) {
    parts.push(`<div class="alert-card"><strong>Warning (${esc(w.code)}) — ${esc(w.fileName)}</strong>${esc(w.message)}</div>`);
  }
  for (const tx837 of batch.all837s || []) {
    parts.push(`
      <div class="alert-card is-info">
        <strong>X12 ${esc(tx837.flavor)} Detected — ${esc(tx837.fileName)}</strong>
        Billing Provider: ${esc(tx837.billingProvider || '—')} · Claims: ${tx837.claims.length} · Service Lines: ${tx837.serviceLineCount} · Total Billed: <strong>${esc(formatUsd(tx837.totalBilledCents))}</strong>.
        (837 claim submission summary parsed; EFT/PLB reconciliation applies to 835 ERA remittances.)
      </div>`);
  }
  return parts.join('');
}

export function renderReconcileHeaderHtml(batch) {
  const t = batch.totals;
  const statusClass = t.matched ? 'is-matched' : 'is-variance';
  const statusText = t.matched
    ? 'RECONCILED TO THE CENT ($0.00 Variance)'
    : `VARIANCE DETECTED (${formatUsd(t.varianceCents)})`;
  const formula = `Claims Paid ${formatUsd(t.claimPaidCents)} − PLB Net ${formatUsd(t.plbCents)} = Expected EFT ${formatUsd(t.expectedEftCents)} vs BPR02 ${formatUsd(t.bprPaymentCents)}`;

  const bannerHtml = `
    <div class="reconcile-status">${esc(statusText)}</div>
    <div class="reconcile-formula">${esc(formula)}</div>`;

  const kpiHtml = `
    <div class="kpi-card">
      <div class="kpi-label">Total Billed (CLP03)</div>
      <div class="kpi-value">${esc(formatUsd(t.billedCents))}</div>
      <div class="kpi-sub">${t.claimCount} claim(s) across ${batch.remitCount} ERA(s)</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Claims Paid (CLP04)</div>
      <div class="kpi-value">${esc(formatUsd(t.claimPaidCents))}</div>
      <div class="kpi-sub">Patient Resp: ${esc(formatUsd(t.patientRespCents))}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">PLB Net Adjustment</div>
      <div class="kpi-value">${esc(formatUsd(t.plbCents))}</div>
      <div class="kpi-sub">${batch.allPlbs.length} PLB line(s) · +reduces / &minus;credits EFT</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Actual EFT (BPR02)</div>
      <div class="kpi-value ${t.matched ? 'is-good' : 'is-warn'}">${esc(formatUsd(t.bprPaymentCents))}</div>
      <div class="kpi-sub">Variance: ${esc(formatUsd(t.varianceCents))}</div>
    </div>`;

  return { statusClass, bannerHtml, kpiHtml };
}

export function renderReconcilePanelHtml(batch) {
  const remitRows = batch.remits.map((r) => `
    <tr>
      <td class="cell-primary" data-label="EFT Trace &amp; File"><strong>${esc(r.traceNumber)}</strong><span class="sub-note">${esc(r.fileName)}</span></td>
      <td class="cell-meta" data-label="Payer &amp; Date">${esc(r.payerName)}<span class="sub-note">${esc(r.effectiveDate)} · ${esc(r.paymentMethod)}${r.creditDebit === 'D' ? ' · Debit' : ''}${r.handlingCode === 'H' ? ' · Notification Only' : ''}</span></td>
      <td class="num cell-metric" data-label="Claims Paid">${esc(formatUsd(r.sumClaimPaidCents))}</td>
      <td class="num cell-metric" data-label="PLB Net">${esc(formatUsd(r.sumPlbCents))}</td>
      <td class="num cell-metric" data-label="Expected EFT">${esc(formatUsd(r.expectedEftCents))}</td>
      <td class="num cell-metric" data-label="BPR02 EFT"><strong>${esc(formatUsd(r.bprPaymentCents))}</strong></td>
      <td class="cell-status" data-label="Status">${r.matched
        ? '<span class="pill pill-good">Matched $0.00</span>'
        : `<span class="pill pill-action">Var ${esc(formatUsd(r.varianceCents))}</span>`}</td>
    </tr>`).join('');

  const plbRows = batch.allPlbs.map((p) => `
    <tr>
      <td class="cell-primary" data-label="PLB Code"><strong>${esc(p.reasonCode)}</strong><span class="sub-note">${esc(p.reasonLabel)}</span></td>
      <td class="cell-detail" data-label="Meaning">${esc(p.reasonDesc)}</td>
      <td class="cell-meta" data-label="Reference &amp; Trace"><code>${esc(p.referenceId || '—')}</code><span class="sub-note">Trace: ${esc(p.traceNumber)}</span></td>
      <td class="num cell-metric" data-label="Raw PLB">${esc(formatUsd(p.amountCents))}</td>
      <td class="num cell-metric" data-label="EFT Impact"><strong>${esc(formatUsd(p.eftImpactCents))}</strong></td>
      <td class="cell-status" data-label="Direction">${p.direction === 'credit'
        ? '<span class="pill pill-good">Credit (+EFT)</span>'
        : '<span class="pill pill-amber">Deduction (&minus;EFT)</span>'}</td>
    </tr>`).join('');

  const payerRows = (batch.payerSummaries || []).map((p) => `
    <tr>
      <td class="cell-primary" data-label="Payer"><strong>${esc(p.payerName)}</strong><span class="sub-note">${p.remitCount} ERA(s) · ${p.claimCount} claim(s)</span></td>
      <td class="num cell-metric" data-label="Billed">${esc(formatUsd(p.billedCents))}</td>
      <td class="num cell-metric" data-label="Claims Paid">${esc(formatUsd(p.claimPaidCents))}</td>
      <td class="num cell-metric" data-label="PLB Net">${esc(formatUsd(p.plbCents))}</td>
      <td class="num cell-metric" data-label="Net EFT"><strong>${esc(formatUsd(p.bprPaymentCents))}</strong></td>
      <td class="cell-status" data-label="Status">${p.matched
        ? '<span class="pill pill-good">Balanced</span>'
        : `<span class="pill pill-action">Var ${esc(formatUsd(p.varianceCents))}</span>`}</td>
    </tr>`).join('');

  return `
    <h3 class="section-heading">Per-Remittance EFT Reconciliation (Sum(CLP04) &minus; Sum(PLB) = BPR02)</h3>
    <div class="table-scroll">
      <table class="data-table table-remits">
        <thead>
          <tr><th>EFT Trace &amp; File</th><th>Payer &amp; Date</th><th class="num">Claims Paid</th><th class="num">PLB Net</th><th class="num">Expected EFT</th><th class="num">BPR02 EFT</th><th>Status</th></tr>
        </thead>
        <tbody>${remitRows || '<tr class="empty-row"><td colspan="7">No 835 remittances loaded.</td></tr>'}</tbody>
      </table>
    </div>
    <h3 class="section-heading">Payer-Level Deposit Summary (${(batch.payerSummaries || []).length} Payer${(batch.payerSummaries || []).length === 1 ? '' : 's'})</h3>
    <div class="table-scroll">
      <table class="data-table table-payers">
        <thead>
          <tr><th>Payer</th><th class="num">Total Billed</th><th class="num">Claims Paid</th><th class="num">PLB Net</th><th class="num">Net EFT (BPR02)</th><th>Status</th></tr>
        </thead>
        <tbody>${payerRows || '<tr class="empty-row"><td colspan="6">No payer totals loaded.</td></tr>'}</tbody>
      </table>
    </div>
    <h3 class="section-heading">Provider-Level Adjustments (PLB Segment Breakdown · ${batch.allPlbs.length})</h3>
    <div class="table-scroll">
      <table class="data-table table-plb">
        <thead>
          <tr><th>PLB Code</th><th>Plain-English Meaning</th><th>Reference &amp; Trace</th><th class="num">Raw PLB</th><th class="num">EFT Impact</th><th>Direction</th></tr>
        </thead>
        <tbody>${plbRows || '<tr class="empty-row"><td colspan="6">No PLB provider-level adjustments in loaded ERA file(s).</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function renderCodeLookupPanelHtml(entries, { query = '', kind = 'ALL' } = {}) {
  const kinds = ['ALL', 'CARC', 'RARC', 'PLB'];
  const pillsHtml = kinds.map((k) => {
    const active = k === kind ? ' is-active' : '';
    const label = k === 'ALL' ? 'All Codes' : k;
    return `<button class="code-filter-btn${active}" data-code-kind="${k}" type="button">${label}</button>`;
  }).join('');

  const rowsHtml = entries.map((item) => {
    const pillCls = item.kind === 'PLB' ? 'pill-amber' : (item.kind === 'RARC' ? 'pill-pr' : (item.code === '45' ? 'pill-co45' : 'pill-action'));
    return `
      <tr>
        <td class="cell-code" data-label="Code"><span class="pill ${pillCls}">${esc(item.displayCode)}</span><span class="sub-note">${esc(item.bucket)}</span></td>
        <td class="cell-primary" data-label="Meaning"><strong>${esc(item.label)}</strong></td>
        <td class="cell-meaning" data-label="Billing Action">${esc(item.action)}</td>
      </tr>`;
  }).join('');

  return `
    <div class="code-search-bar">
      <input id="codeSearchInput" class="code-search-input" type="search" value="${esc(query)}" placeholder="Search CARC, RARC, or PLB (e.g. CO-45, 16, N130, WO, L6, deductible)..." aria-label="Search CARC RARC PLB codes">
      <div class="code-kind-group" role="group" aria-label="Filter code type">${pillsHtml}</div>
    </div>
    <p class="code-search-meta">Showing <strong>${entries.length}</strong> offline code definition(s) — zero network lookup required.</p>
    <div class="table-scroll">
      <table class="data-table table-codes">
        <thead>
          <tr><th>Code &amp; Category</th><th>Plain-English Definition</th><th>Recommended Next Action</th></tr>
        </thead>
        <tbody>${rowsHtml || '<tr class="empty-row"><td colspan="3">No matching CARC, RARC, or PLB code found in offline dictionary.</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function renderDenialsPanelHtml(triage, filteredRows, { includeCo45, actionableOnly }) {
  const s = triage.stats;
  const rowsHtml = filteredRows.map((row) => {
    const pillClass = row.isActionable ? 'pill-action' : (row.isCo45 ? 'pill-co45' : 'pill-pr');
    return `
      <tr>
        <td class="cell-claim" data-label="Claim &amp; Patient"><strong>${esc(row.claimControl)}</strong><span class="sub-note">${esc(row.patientName)} · ${esc(row.serviceDate)}</span></td>
        <td class="cell-cpt" data-label="CPT &amp; Payer"><code>${esc(row.procedureCode)}</code><span class="sub-note">${esc(row.payerName)}</span></td>
        <td class="cell-code" data-label="Code &amp; Triage"><span class="pill ${pillClass}">${esc(row.codeKey)}</span><span class="sub-note">${esc(row.bucketLabel)}</span></td>
        <td class="num cell-amount" data-label="Amount"><strong>${esc(formatUsd(row.amountCents))}</strong></td>
        <td class="cell-meaning" data-label="CARC / RARC &amp; Next Action">
          <strong>${esc(row.carcLabel)}</strong>
          ${row.rarcText ? `<span class="rarc-note">RARC: ${esc(row.rarcText)}</span>` : ''}
          <span class="sub-note">Next: ${esc(row.recommendedAction)}</span>
        </td>
      </tr>`;
  }).join('');

  return `
    <div class="triage-controls">
      <div class="toggle-group">
        <label class="toggle-label">
          <input id="toggleHideCo45" type="checkbox" ${includeCo45 ? '' : 'checked'}>
          <span>Hide CO-45 Contractual Write-Offs (${s.co45Count} · ${esc(formatUsd(s.co45TotalCents))})</span>
        </label>
        <label class="toggle-label">
          <input id="toggleActionableOnly" type="checkbox" ${actionableOnly ? 'checked' : ''}>
          <span>Actionable Denials Only (Hide PR-1/2/3)</span>
        </label>
      </div>
      <div class="triage-pills">
        <span class="pill pill-action">Actionable: ${s.actionableCount} (${esc(formatUsd(s.actionableTotalCents))})</span>
        <span class="pill pill-pr">Patient Resp: ${esc(formatUsd(s.patientRespTotalCents))}</span>
        <span class="pill pill-co45">CO-45: ${esc(formatUsd(s.co45TotalCents))}</span>
      </div>
      <div class="triage-actions">
        <button id="copyAppealChecklistBtn" class="btn-secondary" type="button">Copy Redacted Appeal Checklist</button>
        <span id="copyAppealStatus" class="sub-note" role="status" aria-live="polite">Zero-PHI summary grouped by CARC/RARC</span>
      </div>
    </div>
    <div id="clear835ValueBarDenials" class="value-bar" hidden></div>
    <div class="table-scroll">
      <table class="data-table table-denials">
        <thead>
          <tr><th>Claim &amp; Patient</th><th>CPT &amp; Payer</th><th>Code &amp; Triage</th><th class="num">Amount</th><th>CARC / RARC Meaning &amp; Appeal Action</th></tr>
        </thead>
        <tbody>${rowsHtml || '<tr class="empty-row"><td colspan="5">No adjustment rows match current filter (toggle CO-45 above to view contractual write-offs).</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function renderClaimsPanelHtml(batch) {
  const rows = batch.allClaims.map((c, idx) => {
    const status = CLAIM_STATUS_CODES[c.statusCode] || `Status ${c.statusCode || '—'}`;
    const cpts = (c.services || []).map((s) => s.procedureCode).filter(Boolean).join(', ') || '—';
    const isReversal = c.statusCode === '22' || c.paidCents < 0;
    const isDenied = c.statusCode === '4' || c.paidCents === 0;
    const statusPill = isReversal ? 'pill-amber' : (isDenied ? 'pill-action' : 'pill-good');
    return `
      <tr>
        <td class="cell-primary" data-label="Claim Control #"><strong>${esc(c.claimControl)}</strong><span class="sub-note">${esc(c.payerName)}</span></td>
        <td class="cell-meta" data-label="Patient">${esc(c.patientName || 'UNKNOWN')}<span class="sub-note">ID: ${esc(c.memberId || '—')}</span></td>
        <td class="cell-status" data-label="Adjudication &amp; CPT"><span class="pill ${statusPill}">${esc(status)}</span><span class="sub-note">CPT: ${esc(cpts)}</span></td>
        <td class="num cell-metric" data-label="Billed">${esc(formatUsd(c.billedCents))}</td>
        <td class="num cell-metric" data-label="Paid"><strong>${esc(formatUsd(c.paidCents))}</strong></td>
        <td class="num cell-metric" data-label="Pat Resp">${esc(formatUsd(c.patientRespCents))}</td>
        <td class="cell-action" data-label="EOB"><button class="btn-mini print-claim-btn" data-claim-idx="${idx}" type="button">Print EOB</button></td>
      </tr>`;
  }).join('');

  return `
    <div class="table-scroll">
      <table class="data-table table-claims">
        <thead>
          <tr><th>Claim Control #</th><th>Patient</th><th>Adjudication &amp; CPT</th><th class="num">Billed</th><th class="num">Paid</th><th class="num">Pat Resp</th><th>EOB</th></tr>
        </thead>
        <tbody>${rows || '<tr class="empty-row"><td colspan="7">No claims loaded.</td></tr>'}</tbody>
      </table>
    </div>`;
}
