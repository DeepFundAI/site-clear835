// Zero-dependency X12 835 (005010X221A1) + 837 summary state-machine parser.

import { parseCentsStrict, formatX12Date } from './cents.mjs';
import { detectX12Delimiters, streamX12Segments } from './x12-tokenizer.mjs';

function parseAmount(raw, warnings, label) {
  const res = parseCentsStrict(raw);
  if (!res.ok) {
    warnings.push({ code: 'INVALID_AMOUNT', message: `Non-numeric amount "${res.raw}" in ${label}; treated as $0.00.` });
  }
  return res.cents;
}

function createEmpty835(fileName, stControl) {
  return {
    type: '835',
    fileName,
    stControl: stControl || '0001',
    bpr: {
      handlingCode: '',
      paymentCents: 0,
      creditDebit: 'C',
      method: '',
      effectiveDate: ''
    },
    trn: { traceNumber: '', payerId: '' },
    productionDate: '',
    payer: { name: '', id: '', address: '' },
    payee: { name: '', npi: '', taxId: '', address: '' },
    claims: [],
    plbs: [],
    warnings: [],
    seReceived: false,
    segmentCount: 0
  };
}

function createEmpty837(fileName, stControl, implVersion) {
  const flavor = implVersion.includes('222') ? '837P Professional'
    : implVersion.includes('223') ? '837I Institutional'
    : implVersion.includes('224') ? '837D Dental' : '837 Claim Submission';
  return {
    type: '837',
    fileName,
    stControl: stControl || '0001',
    flavor,
    submitter: '',
    receiver: '',
    billingProvider: '',
    claims: [],
    totalBilledCents: 0,
    serviceLineCount: 0,
    warnings: [],
    seReceived: false
  };
}

export function parseX12File(rawText, fileName = 'uploaded.835') {
  const det = detectX12Delimiters(rawText);
  if (!det.ok) {
    return {
      ok: false,
      fileName,
      delimiters: null,
      transactions835: [],
      transactions837: [],
      warnings: [{ code: det.errorCode, message: det.message }],
      envelopeClosed: false
    };
  }

  const warnings = [];
  const transactions835 = [];
  const transactions837 = [];
  let currentTx = null;
  let current837 = null;
  let activeParty = null;
  let activeClaim = null;
  let activeSvc = null;
  let gsVersion = '';
  let ieaReceived = false;

  for (const { fields, truncated } of streamX12Segments(det.text, det.elementSep, det.segmentTerm)) {
    const tag = (fields[0] || '').trim().toUpperCase();
    if (truncated) {
      warnings.push({ code: 'TRUNCATED_SEGMENT', message: `File ended mid-segment at "${tag || 'EOF'}" without terminator.` });
    }
    if (tag === 'GS') { gsVersion = fields[8] || ''; continue; }
    if (tag === 'IEA') { ieaReceived = true; continue; }

    if (tag === 'ST') {
      const txCode = (fields[1] || '').trim();
      activeParty = null; activeClaim = null; activeSvc = null;
      if (txCode === '835') {
        currentTx = createEmpty835(fileName, fields[2]);
        currentTx.segmentCount = 1;
        current837 = null;
        transactions835.push(currentTx);
      } else if (txCode === '837') {
        current837 = createEmpty837(fileName, fields[2], fields[3] || gsVersion);
        currentTx = null;
        transactions837.push(current837);
      } else {
        currentTx = null; current837 = null;
        warnings.push({ code: 'UNSUPPORTED_ST', message: `Unsupported X12 transaction set ST*${txCode} skipped.` });
      }
      continue;
    }

    if (current837) {
      if (tag === 'NM1') {
        const entity = fields[1];
        const name = [fields[3], fields[4]].filter(Boolean).join(', ');
        if (entity === '41') current837.submitter = name;
        else if (entity === '40') current837.receiver = name;
        else if (entity === '85') current837.billingProvider = name;
      } else if (tag === 'CLM') {
        const billedCents = parseAmount(fields[2], current837.warnings, `CLM*${fields[1] || ''}`);
        current837.claims.push({ claimControl: fields[1] || '', billedCents });
        current837.totalBilledCents += billedCents;
      } else if (tag === 'SV1' || tag === 'SV2' || tag === 'SV3') {
        current837.serviceLineCount += 1;
      } else if (tag === 'SE') {
        current837.seReceived = true;
        current837 = null;
      }
      continue;
    }

    if (!currentTx) continue;
    currentTx.segmentCount += 1;

    if (tag === 'BPR') {
      currentTx.bpr = {
        handlingCode: fields[1] || '',
        paymentCents: parseAmount(fields[2], currentTx.warnings, 'BPR02'),
        creditDebit: (fields[3] || 'C').toUpperCase(),
        method: (fields[4] || '').toUpperCase(),
        effectiveDate: formatX12Date(fields[16])
      };
    } else if (tag === 'TRN') {
      currentTx.trn = { traceNumber: fields[2] || '', payerId: fields[3] || '' };
    } else if (tag === 'N1' && !activeClaim) {
      if (fields[1] === 'PR') {
        activeParty = 'payer';
        currentTx.payer.name = fields[2] || '';
        currentTx.payer.id = fields[4] || '';
      } else if (fields[1] === 'PE') {
        activeParty = 'payee';
        currentTx.payee.name = fields[2] || '';
        currentTx.payee.npi = fields[4] || '';
      } else {
        activeParty = null;
      }
    } else if (tag === 'REF' && !activeClaim && activeParty === 'payee' && fields[1] === 'TJ') {
      currentTx.payee.taxId = fields[2] || '';
    } else if (tag === 'N4' && !activeClaim && activeParty) {
      currentTx[activeParty].address = [fields[1], fields[2], fields[3]].filter(Boolean).join(', ');
    } else if (tag === 'CLP') {
      activeParty = null;
      activeSvc = null;
      activeClaim = {
        claimControl: fields[1] || '',
        statusCode: fields[2] || '',
        billedCents: parseAmount(fields[3], currentTx.warnings, `CLP03(${fields[1] || ''})`),
        paidCents: parseAmount(fields[4], currentTx.warnings, `CLP04(${fields[1] || ''})`),
        patientRespCents: parseAmount(fields[5], currentTx.warnings, `CLP05(${fields[1] || ''})`),
        filingIndicator: fields[6] || '',
        payerClaimControl: fields[7] || '',
        patientName: '',
        memberId: '',
        renderingProvider: '',
        statementStart: '',
        statementEnd: '',
        adjustments: [],
        remarks: [],
        services: []
      };
      currentTx.claims.push(activeClaim);
    } else if (tag === 'NM1' && activeClaim) {
      const entity = fields[1];
      const fullName = [fields[3], fields[4]].filter(Boolean).join(', ');
      if (entity === 'QC' || (entity === 'IL' && !activeClaim.patientName)) {
        activeClaim.patientName = fullName || fields[3] || '';
        activeClaim.memberId = fields[9] || activeClaim.memberId;
      } else if (entity === '82') {
        activeClaim.renderingProvider = fullName || fields[9] || '';
      }
    } else if (tag === 'SVC' && activeClaim) {
      const comp = (fields[1] || '').split(det.componentSep);
      activeSvc = {
        qualifier: comp[0] || 'HC',
        procedureCode: comp[1] || comp[0] || '',
        modifiers: comp.slice(2).filter(Boolean),
        billedCents: parseAmount(fields[2], currentTx.warnings, `SVC02(${comp[1] || ''})`),
        paidCents: parseAmount(fields[3], currentTx.warnings, `SVC03(${comp[1] || ''})`),
        units: fields[5] || '1',
        serviceDate: '',
        allowedCents: null,
        adjustments: [],
        remarks: []
      };
      activeClaim.services.push(activeSvc);
    } else if (tag === 'CAS' && activeClaim) {
      const group = (fields[1] || '').toUpperCase();
      const target = activeSvc ? activeSvc.adjustments : activeClaim.adjustments;
      for (let i = 2; i < fields.length; i += 3) {
        const reasonCode = (fields[i] || '').trim().toUpperCase();
        if (!reasonCode) continue;
        const amountCents = parseAmount(fields[i + 1], currentTx.warnings, `CAS(${group}-${reasonCode})`);
        target.push({ group, reasonCode, amountCents, quantity: fields[i + 2] || '' });
      }
    } else if (tag === 'DTM') {
      const q = fields[1];
      const dt = formatX12Date(fields[2]);
      if (!activeClaim && q === '405') currentTx.productionDate = dt;
      else if (activeSvc && (q === '472' || q === '150')) activeSvc.serviceDate = dt;
      else if (activeClaim && q === '232') activeClaim.statementStart = dt;
      else if (activeClaim && q === '233') activeClaim.statementEnd = dt;
    } else if (tag === 'AMT' && activeSvc && fields[1] === 'B6') {
      activeSvc.allowedCents = parseAmount(fields[2], currentTx.warnings, 'AMT*B6');
    } else if (tag === 'LQ' && fields[1] === 'HE' && activeClaim) {
      const rarc = (fields[2] || '').trim().toUpperCase();
      if (rarc) (activeSvc ? activeSvc.remarks : activeClaim.remarks).push(rarc);
    } else if (tag === 'PLB') {
      activeClaim = null; activeSvc = null;
      const providerId = fields[1] || '';
      const fiscalDate = formatX12Date(fields[2]);
      for (let i = 3; i < fields.length; i += 2) {
        if (!fields[i]) continue;
        const parts = fields[i].split(det.componentSep);
        const reasonCode = (parts[0] || '').trim().toUpperCase();
        const referenceId = parts.slice(1).join(det.componentSep).trim();
        const amountCents = parseAmount(fields[i + 1], currentTx.warnings, `PLB(${reasonCode})`);
        currentTx.plbs.push({ providerId, fiscalDate, reasonCode, referenceId, amountCents });
      }
    } else if (tag === 'SE') {
      currentTx.seReceived = true;
      currentTx = null; activeClaim = null; activeSvc = null;
    }
  }

  for (const tx of transactions835) {
    if (!tx.seReceived) {
      tx.warnings.push({ code: 'TRUNCATED_ENVELOPE', message: `Transaction ST*835*${tx.stControl} is missing SE closing segment; partial claims recovered.` });
    }
  }
  if (!ieaReceived) {
    warnings.push({ code: 'MISSING_IEA', message: 'Missing IEA interchange trailer; file may be truncated.' });
  }

  return {
    ok: transactions835.length > 0 || transactions837.length > 0,
    fileName,
    delimiters: {
      elementSep: det.elementSep,
      componentSep: det.componentSep,
      segmentTerm: det.segmentTerm,
      isaMode: det.isaMode
    },
    transactions835,
    transactions837,
    warnings,
    envelopeClosed: ieaReceived
  };
}
