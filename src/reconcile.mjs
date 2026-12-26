// Exact-cent X12 835 reconciliation engine: Sum(CLP04) - Sum(PLB) === BPR02.

import { lookupPlb } from './carc-rarc.mjs';

export function reconcileTransaction(tx) {
  let sumBilledCents = 0;
  let sumClaimPaidCents = 0;
  let sumPatientRespCents = 0;

  for (const clm of tx.claims) {
    sumBilledCents += clm.billedCents;
    sumClaimPaidCents += clm.paidCents;
    sumPatientRespCents += clm.patientRespCents;
  }

  let sumPlbCents = 0;
  let plbDeductionsCents = 0;
  let plbCreditsCents = 0;
  const plbItems = tx.plbs.map((item) => {
    sumPlbCents += item.amountCents;
    if (item.amountCents >= 0) plbDeductionsCents += item.amountCents;
    else plbCreditsCents += Math.abs(item.amountCents);
    const meta = lookupPlb(item.reasonCode);
    return {
      ...item,
      fileName: tx.fileName,
      traceNumber: tx.trn.traceNumber,
      payerName: tx.payer.name,
      effectiveDate: tx.bpr.effectiveDate || tx.productionDate,
      reasonLabel: meta.label,
      reasonDesc: meta.desc,
      // Positive PLB reduces EFT payment; negative PLB increases EFT payment.
      eftImpactCents: -item.amountCents,
      direction: item.amountCents >= 0 ? 'deduction' : 'credit'
    };
  });

  const expectedEftCents = sumClaimPaidCents - sumPlbCents;
  const creditDebit = (tx.bpr.creditDebit || 'C').toUpperCase();
  const bprPaymentCents = creditDebit === 'D'
    ? -Math.abs(tx.bpr.paymentCents)
    : tx.bpr.paymentCents;
  const varianceCents = expectedEftCents - bprPaymentCents;

  return {
    fileName: tx.fileName,
    stControl: tx.stControl,
    payerName: tx.payer.name || 'Unknown Payer',
    payeeName: tx.payee.name || 'Unknown Payee',
    traceNumber: tx.trn.traceNumber || '—',
    effectiveDate: tx.bpr.effectiveDate || tx.productionDate || '—',
    handlingCode: tx.bpr.handlingCode || '',
    creditDebit,
    paymentMethod: tx.bpr.method || '—',
    claimCount: tx.claims.length,
    sumBilledCents,
    sumClaimPaidCents,
    sumPatientRespCents,
    sumPlbCents,
    plbDeductionsCents,
    plbCreditsCents,
    expectedEftCents,
    bprPaymentCents,
    varianceCents,
    matched: varianceCents === 0,
    plbItems,
    warnings: tx.warnings
  };
}

export function reconcileBatch(parsedFiles) {
  const remits = [];
  const allClaims = [];
  const allPlbs = [];
  const all837s = [];
  const allWarnings = [];

  let totalBilledCents = 0;
  let totalClaimPaidCents = 0;
  let totalPatientRespCents = 0;
  let totalPlbCents = 0;
  let totalExpectedEftCents = 0;
  let totalBprPaymentCents = 0;

  for (const pf of parsedFiles) {
    for (const w of pf.warnings || []) {
      allWarnings.push({ fileName: pf.fileName, ...w });
    }
    for (const tx837 of pf.transactions837 || []) {
      all837s.push(tx837);
      for (const w of tx837.warnings || []) {
        allWarnings.push({ fileName: pf.fileName, ...w });
      }
    }
    for (const tx of pf.transactions835 || []) {
      const rec = reconcileTransaction(tx);
      remits.push(rec);
      totalBilledCents += rec.sumBilledCents;
      totalClaimPaidCents += rec.sumClaimPaidCents;
      totalPatientRespCents += rec.sumPatientRespCents;
      totalPlbCents += rec.sumPlbCents;
      totalExpectedEftCents += rec.expectedEftCents;
      totalBprPaymentCents += rec.bprPaymentCents;

      for (const w of tx.warnings || []) {
        allWarnings.push({ fileName: pf.fileName, ...w });
      }
      for (const plb of rec.plbItems) {
        allPlbs.push(plb);
      }
      for (const clm of tx.claims) {
        allClaims.push({
          ...clm,
          fileName: tx.fileName,
          payerName: rec.payerName,
          payeeName: rec.payeeName,
          traceNumber: rec.traceNumber,
          effectiveDate: rec.effectiveDate
        });
      }
    }
  }

  const payerMap = new Map();
  for (const rec of remits) {
    const key = rec.payerName || 'Unknown Payer';
    if (!payerMap.has(key)) {
      payerMap.set(key, {
        payerName: key,
        remitCount: 0,
        claimCount: 0,
        billedCents: 0,
        claimPaidCents: 0,
        patientRespCents: 0,
        plbCents: 0,
        expectedEftCents: 0,
        bprPaymentCents: 0,
        varianceCents: 0,
        matched: true
      });
    }
    const row = payerMap.get(key);
    row.remitCount += 1;
    row.claimCount += rec.claimCount;
    row.billedCents += rec.sumBilledCents;
    row.claimPaidCents += rec.sumClaimPaidCents;
    row.patientRespCents += rec.sumPatientRespCents;
    row.plbCents += rec.sumPlbCents;
    row.expectedEftCents += rec.expectedEftCents;
    row.bprPaymentCents += rec.bprPaymentCents;
    row.varianceCents += rec.varianceCents;
    row.matched = row.matched && rec.matched && row.varianceCents === 0;
  }
  const payerSummaries = Array.from(payerMap.values()).sort(
    (a, b) => Math.abs(b.bprPaymentCents) - Math.abs(a.bprPaymentCents)
  );

  const totalVarianceCents = totalExpectedEftCents - totalBprPaymentCents;
  const allMatched = remits.length > 0 && remits.every((r) => r.matched) && totalVarianceCents === 0;

  return {
    fileCount: parsedFiles.length,
    remitCount: remits.length,
    remits,
    payerSummaries,
    allClaims,
    allPlbs,
    all837s,
    allWarnings,
    totals: {
      claimCount: allClaims.length,
      billedCents: totalBilledCents,
      claimPaidCents: totalClaimPaidCents,
      patientRespCents: totalPatientRespCents,
      plbCents: totalPlbCents,
      expectedEftCents: totalExpectedEftCents,
      bprPaymentCents: totalBprPaymentCents,
      varianceCents: totalVarianceCents,
      matched: allMatched
    }
  };
}
