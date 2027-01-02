// UTF-8 BOM + CSV formula-injection safe exporters (QuickBooks Ready & Denials Appeal Queue).

import { formatPlainDecimal } from './cents.mjs';
import { CLAIM_STATUS_CODES } from './carc-rarc.mjs';

export const UTF8_BOM = '\uFEFF';

/**
 * RFC-4180 CSV cell serializer with spreadsheet formula-injection neutralization.
 * For text cells, any value whose leading content begins with =, +, -, @, TAB, or CR
 * is prefixed with a single quote (') so Excel/Sheets cannot execute it as a formula.
 */
export function sanitizeCsvCell(value, { numeric = false } = {}) {
  let text = String(value ?? '');
  if (numeric) {
    // Numeric cells must strictly match plain decimal numbers; otherwise downgrade to text sanitization.
    if (/^-?\d+(?:\.\d+)?$/.test(text.trim())) {
      return text.trim();
    }
  }
  const normalized = text.replace(/\r\n/g, '\n');
  if (/^[\t\r]/.test(normalized) || /^[\t\r ]*[=+\-@]/.test(normalized)) {
    text = `'${normalized}`;
  } else {
    text = normalized;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function toCsvLine(cells) {
  return cells.map((cell) => {
    if (cell && typeof cell === 'object' && 'v' in cell) {
      return sanitizeCsvCell(cell.v, { numeric: Boolean(cell.numeric) });
    }
    return sanitizeCsvCell(cell, { numeric: false });
  }).join(',');
}

function sumClaimBucketCents(claim) {
  let co45Cents = 0;
  let otherAdjCents = 0;
  const codeSet = new Set();
  const collect = (adjList) => {
    for (const a of adjList || []) {
      codeSet.add(`${a.group}-${a.reasonCode}`);
      if (a.group === 'CO' && a.reasonCode === '45') co45Cents += a.amountCents;
      else if (a.group !== 'PR') otherAdjCents += a.amountCents;
    }
  };
  collect(claim.adjustments);
  for (const s of claim.services || []) collect(s.adjustments);
  return { co45Cents, otherAdjCents, codes: [...codeSet].join('; ') };
}

/**
 * QuickBooks-ready EFT reconciliation CSV.
 * Summing the "Net EFT Impact (USD)" column equals the exact BPR02 EFT deposit.
 */
export function buildQuickBooksCsv(batch, { maxClaims = null } = {}) {
  const headers = [
    'Effective Date',
    'EFT / Check Trace',
    'Payer Name',
    'Entry Type',
    'Claim / Reference ID',
    'Patient / Provider Entity',
    'Status / PLB Reason',
    'Billed (USD)',
    'Net EFT Impact (USD)',
    'Patient Resp (USD)',
    'CO-45 Write-Off (USD)',
    'Other Adj (USD)',
    'CARC / Memo',
    'Source File'
  ];
  const lines = [toCsvLine(headers)];
  const allClaims = batch.allClaims || [];
  const cap = Number.isInteger(maxClaims) && maxClaims > 0 ? maxClaims : null;
  const exportClaims = cap !== null && allClaims.length > cap ? allClaims.slice(0, cap) : allClaims;

  for (const clm of exportClaims) {
    const { co45Cents, otherAdjCents, codes } = sumClaimBucketCents(clm);
    const statusText = CLAIM_STATUS_CODES[clm.statusCode] || `Status ${clm.statusCode || '—'}`;
    lines.push(toCsvLine([
      clm.effectiveDate,
      clm.traceNumber,
      clm.payerName,
      'Claim Payment',
      clm.claimControl,
      clm.patientName || 'UNKNOWN',
      statusText,
      { v: formatPlainDecimal(clm.billedCents), numeric: true },
      { v: formatPlainDecimal(clm.paidCents), numeric: true },
      { v: formatPlainDecimal(clm.patientRespCents), numeric: true },
      { v: formatPlainDecimal(co45Cents), numeric: true },
      { v: formatPlainDecimal(otherAdjCents), numeric: true },
      codes || 'Paid as billed',
      clm.fileName
    ]));
  }

  for (const plb of batch.allPlbs || []) {
    lines.push(toCsvLine([
      plb.effectiveDate,
      plb.traceNumber,
      plb.payerName,
      plb.direction === 'credit' ? 'PLB Credit (+EFT)' : 'PLB Deduction (-EFT)',
      plb.referenceId || plb.reasonCode,
      plb.providerId || 'PROVIDER-LEVEL',
      `${plb.reasonCode} — ${plb.reasonLabel}`,
      { v: '0.00', numeric: true },
      { v: formatPlainDecimal(plb.eftImpactCents), numeric: true },
      { v: '0.00', numeric: true },
      { v: '0.00', numeric: true },
      { v: formatPlainDecimal(plb.amountCents), numeric: true },
      plb.reasonDesc,
      plb.fileName
    ]));
  }

  if (cap !== null && allClaims.length > cap) {
    const omitted = allClaims.length - cap;
    lines.push(toCsvLine([
      '',
      '',
      '',
      'FREE_TIER_LIMIT',
      `CLAIMS_${cap + 1}_PLUS_LOCKED`,
      `${omitted} more real claim(s) omitted`,
      `Unlock full QuickBooks CSV & multi-file batch export — $19.90 once at https://clear835.deepfundai.com/`,
      { v: '0.00', numeric: true },
      { v: '0.00', numeric: true },
      { v: '0.00', numeric: true },
      { v: '0.00', numeric: true },
      { v: '0.00', numeric: true },
      `Free tier exports first ${cap} claims per real file`,
      ''
    ]));
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

/**
 * Actionable Denials Appeal Queue CSV (respects CO-45 filter selection).
 */
export function buildDenialsCsv(filteredRows, { maxClaims = null } = {}) {
  const headers = [
    'Claim Control #',
    'Payer Claim #',
    'Patient Name',
    'Payer Name',
    'Service Date',
    'Procedure / CPT',
    'Group-CARC',
    'Adjustment (USD)',
    'Triage Bucket',
    'CARC Plain-English Meaning',
    'RARC Remarks',
    'Recommended Next Action',
    'Source File'
  ];
  const lines = [toCsvLine(headers)];
  const rows = filteredRows || [];
  const cap = Number.isInteger(maxClaims) && maxClaims > 0 ? maxClaims : null;
  const allowedClaimIds = new Set();
  const omittedClaimIds = new Set();
  const exportRows = [];

  for (const row of rows) {
    if (cap !== null) {
      const key = `${row.fileName || ''}|${row.claimControl || ''}`;
      if (!allowedClaimIds.has(key)) {
        if (allowedClaimIds.size < cap) {
          allowedClaimIds.add(key);
        } else {
          omittedClaimIds.add(key);
          continue;
        }
      }
    }
    exportRows.push(row);
  }

  for (const row of exportRows) {
    lines.push(toCsvLine([
      row.claimControl,
      row.payerClaimControl || '—',
      row.patientName,
      row.payerName,
      row.serviceDate,
      row.procedureCode,
      row.codeKey,
      { v: formatPlainDecimal(row.amountCents), numeric: true },
      row.bucketLabel,
      row.carcLabel,
      row.rarcText || '—',
      row.recommendedAction,
      row.fileName
    ]));
  }

  if (cap !== null && omittedClaimIds.size > 0) {
    lines.push(toCsvLine([
      'FREE_TIER_LIMIT',
      `CLAIMS_${cap + 1}_PLUS_LOCKED`,
      `${omittedClaimIds.size} more real claim(s) omitted`,
      '',
      '',
      '',
      '',
      { v: '0.00', numeric: true },
      'Upgrade Required',
      `Unlock full Denials Appeal CSV & multi-file batch export — $19.90 once`,
      '',
      'Visit https://clear835.deepfundai.com/ for a one-time offline license',
      ''
    ]));
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}
