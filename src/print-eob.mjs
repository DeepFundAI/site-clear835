// Clean @media print EOB renderer (supports both full batch and single-claim EOB).

import { formatUsd } from './cents.mjs';
import { CLAIM_STATUS_CODES, lookupCarc, lookupRarc } from './carc-rarc.mjs';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderClaimBlock(clm) {
  const status = CLAIM_STATUS_CODES[clm.statusCode] || `Status ${clm.statusCode || '—'}`;
  const svcRows = (clm.services || []).map((svc) => {
    const adjSummary = (svc.adjustments || []).map((a) => {
      const meaning = lookupCarc(a.reasonCode).label;
      return `${a.group}-${a.reasonCode} (${formatUsd(a.amountCents)}): ${meaning}`;
    }).join('; ');
    const rarcSummary = (svc.remarks || []).map((r) => `${r}: ${lookupRarc(r)}`).join('; ');
    return `
      <tr>
        <td>${esc(svc.serviceDate || clm.statementStart || '—')}</td>
        <td>${esc([svc.procedureCode, ...svc.modifiers].filter(Boolean).join(':'))}</td>
        <td class="num">${esc(formatUsd(svc.billedCents))}</td>
        <td class="num">${esc(formatUsd(svc.paidCents))}</td>
        <td>${esc(adjSummary || '—')}${rarcSummary ? `<br><em>Remarks: ${esc(rarcSummary)}</em>` : ''}</td>
      </tr>`;
  }).join('');

  return `
    <div class="print-claim-card">
      <div class="print-claim-head">
        <strong>Claim #${esc(clm.claimControl)}</strong>
        <span>Patient: ${esc(clm.patientName || 'UNKNOWN')}</span>
        <span>Status: ${esc(status)}</span>
      </div>
      <div class="print-claim-meta">
        <span>Payer: ${esc(clm.payerName)}</span>
        <span>EFT Trace: ${esc(clm.traceNumber)}</span>
        <span>Billed: ${esc(formatUsd(clm.billedCents))}</span>
        <span>Paid: ${esc(formatUsd(clm.paidCents))}</span>
        <span>Patient Resp: ${esc(formatUsd(clm.patientRespCents))}</span>
      </div>
      <table class="print-table">
        <thead>
          <tr><th>Date</th><th>CPT / Mod</th><th class="num">Billed</th><th class="num">Paid</th><th>CARC / RARC Adjustments</th></tr>
        </thead>
        <tbody>${svcRows || '<tr><td colspan="5">No service lines reported.</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function renderPrintEobHtml(batch, { claimIndex = null, legalDisclaimer = '' } = {}) {
  const isSingle = Number.isInteger(claimIndex) && batch.allClaims[claimIndex];
  const claims = isSingle ? [batch.allClaims[claimIndex]] : batch.allClaims;
  const title = isSingle
    ? `Clear835 Single-Claim EOB Summary — Claim #${claims[0].claimControl}`
    : `Clear835 Batch EOB & EFT Reconciliation Summary (${claims.length} Claims)`;

  const t = batch.totals;
  const recSummary = isSingle ? '' : `
    <div class="print-reconcile">
      <strong>EFT Reconciliation Proof:</strong>
      Claims Paid ${esc(formatUsd(t.claimPaidCents))} &minus; PLB Net ${esc(formatUsd(t.plbCents))}
      = Expected EFT ${esc(formatUsd(t.expectedEftCents))} vs Actual BPR02 ${esc(formatUsd(t.bprPaymentCents))}
      &rarr; <strong>${t.matched ? 'MATCHED ($0.00 Variance)' : `VARIANCE ${esc(formatUsd(t.varianceCents))}`}</strong>
    </div>`;

  return `
    <div class="print-doc">
      <header class="print-header">
        <div>
          <h1>${esc(title)}</h1>
          <p>Generated locally offline (connect-src 'none') · Files loaded: ${esc(String(batch.fileCount))}</p>
        </div>
      </header>
      ${recSummary}
      ${claims.map(renderClaimBlock).join('')}
      <footer class="print-footer">
        ${esc(legalDisclaimer || '100% Client-Side Generic X12 Format Parser · Zero Upload · Not a HIPAA Business Associate / No BAA or Medical/Legal Advice.')}
      </footer>
    </div>`;
}
