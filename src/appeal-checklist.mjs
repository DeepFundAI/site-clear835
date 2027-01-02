// Pure Zero-PHI Redacted Appeal Checklist builder for Clear835 Denials Triage.
// Groups actionable denials by CARC/RARC, totals recoverable amounts, and strips all patient/claim PHI.

import { formatUsd } from './cents.mjs';

function collectPhiTokens(batch, triage) {
  const tokens = new Set();
  const add = (val) => {
    const s = String(val || '').trim();
    if (s.length >= 2) tokens.add(s);
    for (const part of s.split(/[\s,./:-]+/)) {
      if (part.length >= 3) tokens.add(part);
    }
  };
  for (const clm of batch?.allClaims || []) {
    add(clm.patientName);
    add(clm.memberId);
    add(clm.claimControl);
    add(clm.payerClaimControl);
    add(clm.traceNumber);
  }
  for (const row of triage?.rows || []) {
    add(row.patientName);
    add(row.claimControl);
    add(row.payerClaimControl);
    add(row.traceNumber);
  }
  return tokens;
}

export function redactPhiText(text, batch = null, triage = null) {
  let out = String(text || '');
  out = out.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED-SSN]');
  out = out.replace(/\b\d{9}\b/g, '[REDACTED-ID]');
  out = out.replace(/\b(?:19|20)\d{2}[-/](?:0[1-9]|1[0-2])[-/](?:0[1-9]|[12]\d|3[01])\b/g, '[REDACTED-DATE]');
  out = out.replace(/\b(?:0[1-9]|1[0-2])[-/](?:0[1-9]|[12]\d|3[01])[-/](?:19|20)\d{2}\b/g, '[REDACTED-DATE]');
  out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED-EMAIL]');
  const tokens = [...collectPhiTokens(batch, triage)].sort((a, b) => b.length - a.length);
  for (const tok of tokens) {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '[REDACTED-PHI]');
  }
  return out;
}

export function buildRedactedAppealChecklist(triage, batch = null) {
  const safeTriage = triage || { rows: [], stats: { actionableCount: 0, actionableTotalCents: 0, co45Count: 0, co45TotalCents: 0 } };
  const actionable = (safeTriage.rows || []).filter((r) => r.isActionable);
  const totals = batch?.totals;
  const reconLine = totals
    ? (totals.matched
      ? `EFT/PLB Reconciliation: MATCHED $0.00 variance (BPR02 ${formatUsd(totals.bprPaymentCents)})`
      : `EFT/PLB Reconciliation: VARIANCE ${formatUsd(totals.varianceCents)} (BPR02 ${formatUsd(totals.bprPaymentCents)})`)
    : 'EFT/PLB Reconciliation: Local RAM batch';

  const lines = [
    'Clear835 — Redacted Denial Appeal Checklist (Zero-PHI)',
    reconLine,
    `Recoverable Actionable Denials: ${actionable.length} line(s) totaling ${formatUsd(safeTriage.stats?.actionableTotalCents || 0)} (CO-45 contractual write-offs excluded: ${safeTriage.stats?.co45Count || 0})`,
    'HIPAA Privacy Notice: Strictly de-identified — 0 patient names, 0 member IDs, 0 claim control numbers, and 0 service dates included.',
    ''
  ];

  if (actionable.length === 0) {
    lines.push('No actionable denials detected in current ERA batch. Only contractual write-offs or patient responsibility balances present.');
    return redactPhiText(lines.join('\n'), batch, safeTriage);
  }

  const groups = new Map();
  for (const row of actionable) {
    const rarcs = [...new Set((row.rarcCodes || []).map((c) => String(c).trim()).filter(Boolean))].sort();
    const key = `${row.codeKey}|${rarcs.join(',')}`;
    if (!groups.has(key)) {
      groups.set(key, {
        codeKey: row.codeKey,
        carcLabel: row.carcLabel,
        recommendedAction: row.recommendedAction,
        rarcs,
        rarcText: row.rarcText || '',
        count: 0,
        totalCents: 0
      });
    }
    const g = groups.get(key);
    g.count += 1;
    g.totalCents += Number(row.amountCents || 0);
  }

  const sorted = [...groups.values()].sort((a, b) => b.totalCents - a.totalCents);
  lines.push('Grouped Appeal Queue (sorted by recoverable dollar impact):');
  for (const g of sorted) {
    const rarcSuffix = g.rarcs.length > 0 ? ` + RARC [${g.rarcs.join(', ')}]` : '';
    lines.push(`- ${g.codeKey}${rarcSuffix} | ${g.count} line(s) | ${formatUsd(g.totalCents)} — ${g.carcLabel}`);
    if (g.rarcText) lines.push(`  Remark Context: ${g.rarcText}`);
    lines.push(`  Follow-Up Action: ${g.recommendedAction}`);
  }
  lines.push('', 'Generated 100% locally in browser RAM via https://clear835.deepfundai.com/ (CSP connect-src none).');

  return redactPhiText(lines.join('\n'), batch, safeTriage);
}
