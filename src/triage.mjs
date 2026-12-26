// Actionable Denials triage engine with default CO-45 contractual write-off exclusion.

import { GROUP_CODES, lookupCarc, lookupRarc } from './carc-rarc.mjs';

export function classifyAdjustment(group, reasonCode) {
  const g = String(group ?? '').toUpperCase();
  const r = String(reasonCode ?? '').toUpperCase();
  if (g === 'CO' && r === '45') {
    return {
      bucket: 'contractual_co45',
      label: 'CO-45 Contractual Write-Off',
      isCo45: true,
      isActionable: false
    };
  }
  if (g === 'PR' && (r === '1' || r === '2' || r === '3')) {
    return {
      bucket: 'patient_resp',
      label: 'Patient Responsibility',
      isCo45: false,
      isActionable: false
    };
  }
  if (g === 'CO' && r === '253') {
    return {
      bucket: 'regulatory_writeoff',
      label: 'Sequestration Adjustment',
      isCo45: false,
      isActionable: false
    };
  }
  return {
    bucket: 'actionable_denial',
    label: 'Actionable Denial',
    isCo45: false,
    isActionable: true
  };
}

/**
 * Flatten every claim-level and service-line CAS adjustment into a structured triage queue.
 */
export function buildTriageQueue(allClaims) {
  const rows = [];
  let co45TotalCents = 0;
  let co45Count = 0;
  let patientRespTotalCents = 0;
  let actionableTotalCents = 0;
  let actionableCount = 0;

  for (const clm of allClaims) {
    const pushRow = (adj, svc) => {
      const codeKey = `${adj.group}-${adj.reasonCode}`;
      const cls = classifyAdjustment(adj.group, adj.reasonCode);
      const carc = lookupCarc(adj.reasonCode);
      const rarcList = svc ? (svc.remarks.length ? svc.remarks : clm.remarks) : clm.remarks;
      const rarcDecoded = rarcList.map((code) => `${code}: ${lookupRarc(code)}`);

      if (cls.isCo45) {
        co45TotalCents += adj.amountCents;
        co45Count += 1;
      } else if (cls.bucket === 'patient_resp') {
        patientRespTotalCents += adj.amountCents;
      } else if (cls.isActionable) {
        actionableTotalCents += adj.amountCents;
        actionableCount += 1;
      }

      rows.push({
        fileName: clm.fileName,
        payerName: clm.payerName,
        traceNumber: clm.traceNumber,
        claimControl: clm.claimControl,
        payerClaimControl: clm.payerClaimControl,
        patientName: clm.patientName || 'UNKNOWN',
        serviceDate: (svc && svc.serviceDate) || clm.statementStart || clm.effectiveDate || '—',
        procedureCode: svc ? [svc.procedureCode, ...svc.modifiers].filter(Boolean).join(':') : 'CLAIM-LEVEL',
        group: adj.group,
        groupLabel: GROUP_CODES[adj.group] || adj.group,
        reasonCode: adj.reasonCode,
        codeKey,
        amountCents: adj.amountCents,
        carcLabel: carc.label,
        recommendedAction: carc.action,
        rarcCodes: rarcList,
        rarcText: rarcDecoded.join(' | '),
        bucket: cls.bucket,
        bucketLabel: cls.label,
        isCo45: cls.isCo45,
        isActionable: cls.isActionable
      });
    };

    for (const adj of clm.adjustments || []) {
      pushRow(adj, null);
    }
    for (const svc of clm.services || []) {
      for (const adj of svc.adjustments || []) {
        pushRow(adj, svc);
      }
    }
  }

  return {
    rows,
    stats: {
      totalRows: rows.length,
      co45Count,
      co45TotalCents,
      patientRespTotalCents,
      actionableCount,
      actionableTotalCents
    }
  };
}

/**
 * Filter triage rows according to UI toggles.
 * By default: exclude CO-45 contractual write-offs so billers focus immediately on actionable denials & balances.
 */
export function filterTriageRows(triage, { includeCo45 = false, actionableOnly = false } = {}) {
  return triage.rows.filter((row) => {
    if (!includeCo45 && row.isCo45) return false;
    if (actionableOnly && !row.isActionable) return false;
    return true;
  });
}
