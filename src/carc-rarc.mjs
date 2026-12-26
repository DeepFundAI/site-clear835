// Offline X12 835 CARC, RARC, Group, Claim Status, and PLB code dictionaries.

export const GROUP_CODES = Object.freeze({
  CO: 'Contractual Obligation',
  PR: 'Patient Responsibility',
  OA: 'Other Adjustment',
  PI: 'Payer Initiated Reduction',
  CR: 'Correction / Reversal'
});

export const CLAIM_STATUS_CODES = Object.freeze({
  '1': 'Processed as Primary',
  '2': 'Processed as Secondary',
  '3': 'Processed as Tertiary',
  '4': 'Denied',
  '19': 'Processed as Primary, Forwarded to Additional Payer(s)',
  '20': 'Processed as Secondary, Forwarded to Additional Payer(s)',
  '21': 'Processed as Tertiary, Forwarded to Additional Payer(s)',
  '22': 'Reversal of Previous Payment',
  '23': 'Not Our Claim, Forwarded to Additional Payer(s)'
});

export const PLB_REASON_CODES = Object.freeze({
  WO: { label: 'Overpayment Recovery', desc: 'Prior overpayment recouped from current EFT payment.' },
  FB: { label: 'Forwarding Balance', desc: 'Unresolved negative balance carried forward from prior remittance.' },
  CS: { label: 'Adjustment', desc: 'Provider-level balance adjustment applied across claims.' },
  L6: { label: 'Interest Owed', desc: 'Prompt-pay statutory interest (typically negative PLB = credit to EFT).' },
  IR: { label: 'IRS Withholding', desc: 'Federal tax backup withholding deducted from provider remittance.' },
  '50': { label: 'Late Charge', desc: 'Penalty or late filing charge applied at provider level.' },
  '72': { label: 'Authorized Return', desc: 'Provider-authorized return of funds to payer.' },
  AH: { label: 'Origination Fee', desc: 'Electronic transaction or clearinghouse origination fee.' },
  AM: { label: 'Applied to Borrower Account', desc: 'Amount redirected to an existing payer advance/loan.' },
  AP: { label: 'Acceleration of Benefits', desc: 'Advance/accelerated Medicare or payer payment recoupment.' },
  B2: { label: 'Rebate', desc: 'Provider-level rebate adjustment.' },
  B3: { label: 'Recovery Allowance', desc: 'Recovery allowance adjustment.' },
  BD: { label: 'Bad Debt Adjustment', desc: 'Provider bad debt settlement adjustment.' },
  BN: { label: 'Bonus', desc: 'Quality/incentive bonus (typically negative PLB = credit to EFT).' },
  C5: { label: 'Temporary Allowance', desc: 'Temporary interim payment or allowance.' },
  CV: { label: 'Capital Passthrough', desc: 'Capital pass-through reimbursement adjustment.' },
  E3: { label: 'Withholding', desc: 'Contractual risk pool or quality withhold.' },
  IP: { label: 'Incentive Premium Payment', desc: 'Incentive payment credit or adjustment.' },
  J1: { label: 'Non-Reimbursable', desc: 'Non-reimbursable provider-level deduction.' },
  L3: { label: 'Penalty', desc: 'Regulatory or contractual penalty deduction.' },
  LE: { label: 'Levy', desc: 'Legal levy or garnishment withheld from EFT.' },
  LS: { label: 'Lump Sum', desc: 'Lump-sum settlement or capitation payment.' },
  OB: { label: 'Offset for Affiliated Providers', desc: 'Cross-provider overpayment offset within group.' },
  PI: { label: 'Periodic Interim Payment', desc: 'Periodic interim payment (PIP) reconciliation.' },
  WU: { label: 'Unspecified Recovery', desc: 'General provider-level recoupment.' }
});

export const CARC_CODES = Object.freeze({
  '1': { label: 'Deductible Amount', action: 'Bill patient per EOB deductible responsibility.' },
  '2': { label: 'Coinsurance Amount', action: 'Bill patient or forward to secondary insurance.' },
  '3': { label: 'Co-payment Amount', action: 'Verify copay collected at visit or bill patient.' },
  '4': { label: 'Procedure code inconsistent with modifier', action: 'Audit CPT/modifier pairing and submit corrected claim.' },
  '11': { label: 'Diagnosis inconsistent with procedure', action: 'Verify ICD-10 medical necessity link and resubmit.' },
  '16': { label: 'Claim/service lacks information or has submission error', action: 'Check RARC remark code, attach missing data, and resubmit.' },
  '18': { label: 'Exact duplicate claim/service', action: 'Verify prior paid EOB; appeal with distinct-service proof if not duplicate.' },
  '22': { label: 'Care may be covered by another payer (COB)', action: 'Verify coordination of benefits and rebill primary payer.' },
  '23': { label: 'Impact of prior payer(s) adjudication', action: 'Confirm primary EOB payment and secondary balance math.' },
  '24': { label: 'Charges covered under a capitation agreement', action: 'Confirm capitated contract terms; write off only if contract applies.' },
  '26': { label: 'Expenses incurred prior to coverage', action: 'Verify eligibility effective dates and bill patient or active plan.' },
  '27': { label: 'Expenses incurred after coverage terminated', action: 'Confirm coverage termination date; check alternate active coverage.' },
  '29': { label: 'Time limit for filing has expired', action: 'Appeal with clearinghouse 277CA acceptance timestamp proof.' },
  '31': { label: 'Patient cannot be identified as our insured', action: 'Verify member ID, DOB, and spelling; resubmit corrected claim.' },
  '45': { label: 'Charge exceeds fee schedule/maximum allowable (Contractual)', action: 'Standard contractual write-off; verify contracted fee schedule.' },
  '49': { label: 'Non-covered routine/preventive exam', action: 'Review benefit plan and preventive diagnosis coding.' },
  '50': { label: 'Non-covered: not deemed medically necessary', action: 'Compile chart notes, LCD/NCD criteria, and file medical necessity appeal.' },
  '59': { label: 'Processed based on multiple or concurrent procedure rules', action: 'Check multiple-procedure reduction rules and modifier 51/59.' },
  '96': { label: 'Non-covered charge(s)', action: 'Check plan exclusions and whether ABN/patient billing applies.' },
  '97': { label: 'Benefit included in payment for another service (Bundled)', action: 'Check NCCI edits; appeal with modifier 25/59/XE/XS if distinct.' },
  '109': { label: 'Claim/service not covered by this payer/contractor', action: 'Route claim to the correct regional payer or carve-out plan.' },
  '119': { label: 'Benefit maximum for this time period has been reached', action: 'Check visit limit ledger and patient responsibility rules.' },
  '125': { label: 'Submission/billing error(s)', action: 'Inspect RARC remark for specific field error and resubmit.' },
  '167': { label: 'This diagnosis is not covered', action: 'Verify primary/secondary ICD-10 coding against payer policy.' },
  '197': { label: 'Precertification/authorization/notification absent', action: 'Attach authorization number or request retroactive authorization.' },
  '204': { label: 'Service/equipment/drug not covered under benefit plan', action: 'Confirm benefit exclusion and patient financial waiver.' },
  '226': { label: 'Information requested from Billing/Rendering Provider not provided', action: 'Submit requested records with appeal cover sheet.' },
  '252': { label: 'Attachment/other documentation required to adjudicate', action: 'Transmit requested clinical attachment (PWK/portal) and reprocess.' },
  '253': { label: 'Sequestration — reduction in federal payment', action: 'Post mandatory 2% Medicare sequestration contractual adjustment.' },
  '5': { label: 'Procedure code/bill type inconsistent with place of service', action: 'Verify POS code (11/02/10/22) matches CPT rules and resubmit.' },
  '15': { label: 'Authorization number is missing, invalid, or does not apply', action: 'Attach valid prior authorization ID or request retro-auth.' },
  '32': { label: 'Our records indicate this dependent is not an eligible dependent', action: 'Verify subscriber relationship and dependent eligibility dates.' },
  '39': { label: 'Services denied at the time authorization/pre-certification was requested', action: 'Review denial letter and pursue peer-to-peer or written appeal.' },
  '55': { label: 'Procedure/treatment/drug deemed experimental or investigational', action: 'Review payer medical policy and attach peer-reviewed literature if appealing.' },
  '95': { label: 'Plan procedures not followed', action: 'Check referral/auth/network rules cited in RARC remark and resubmit.' },
  '100': { label: 'Payment made to patient/insured/responsible party', action: 'Collect payment directly from patient with EOB copy attached.' },
  '140': { label: 'Patient/Insured health identification number and name do not match', action: 'Match exact legal name and subscriber ID on insurance card and rebill.' },
  '151': { label: 'Payment adjusted because payer deems information does not support this many services', action: 'Audit billed units against medical necessity documentation and appeal.' },
  '170': { label: 'Payment denied when performed/billed by this type of provider', action: 'Verify rendering provider taxonomy/credentialing and NPI enrollment.' },
  '181': { label: 'Procedure code was invalid on the date of service', action: 'Check CPT/HCPCS effective/deleted date table and submit replacement code.' },
  '198': { label: 'Precertification/authorization exceeded', action: 'Verify approved visit count and request authorization extension.' },
  '200': { label: 'Expenses incurred during lapse in coverage', action: 'Confirm coverage gap dates; bill secondary coverage or patient.' },
  '222': { label: 'Exceeds the contracted maximum number of hours/days/units', action: 'Check payer MUE/unit cap and submit documentation if medically necessary.' },
  '234': { label: 'This procedure is not paid separately', action: 'Review bundling guidelines; apply distinct-service modifier only if documented.' },
  '242': { label: 'Services not provided by network/primary care providers', action: 'Verify out-of-network benefits or PCP referral requirement.' }
});

export const RARC_CODES = Object.freeze({
  M15: 'Separately billed services/tests have been bundled as they are considered components of the same procedure.',
  M76: 'Missing/incomplete/invalid diagnosis or condition.',
  MA01: 'Alert: If you do not agree with what we approved, you may appeal our decision.',
  MA18: 'Alert: Claim information was forwarded to supplemental insurer.',
  MA130: 'Your claim contains incomplete and/or invalid information and no appeal rights are afforded; submit a corrected claim.',
  N1: 'Alert: You may appeal this decision in writing within the required time limits.',
  N19: 'Procedure code incidental to primary procedure.',
  N20: 'Service not payable with other service rendered on the same date.',
  N30: 'Patient ineligible for this service.',
  N115: 'Decision based on a Local Coverage Determination (LCD).',
  N130: 'Consult plan benefit documents/guidelines for information about restrictions for this service.',
  N362: 'The number of days or units of service exceeds our acceptable maximum.',
  N386: 'Decision based on a National Coverage Determination (NCD).',
  N432: 'Adjustment based on a Recovery Audit.',
  N479: 'Missing Explanation of Benefits (COB) from primary payer.',
  N517: 'Resubmit a new claim with the requested information.',
  N657: 'This should be billed with the appropriate code for these services.'
});

export function lookupCarc(code) {
  const key = String(code ?? '').trim().toUpperCase();
  return CARC_CODES[key] || { label: `Unlisted CARC ${key}`, action: 'Review payer EOB/remittance remarks and verify coding.' };
}

export function lookupRarc(code) {
  const key = String(code ?? '').trim().toUpperCase();
  return RARC_CODES[key] || `Remark code ${key}`;
}

export function lookupPlb(code) {
  const key = String(code ?? '').trim().toUpperCase();
  return PLB_REASON_CODES[key] || { label: `PLB Code ${key}`, desc: 'Provider-level balance adjustment; verify reference ID on payer portal.' };
}

export function getAllCodeDirectoryEntries() {
  const entries = [];
  for (const [code, meta] of Object.entries(CARC_CODES)) {
    const bucket = code === '45'
      ? 'Contractual Write-Off'
      : (code === '1' || code === '2' || code === '3' ? 'Patient Responsibility' : 'Actionable Denial / Audit');
    entries.push({
      kind: 'CARC',
      code,
      displayCode: `CARC ${code}`,
      label: meta.label,
      action: meta.action,
      bucket
    });
  }
  for (const [code, desc] of Object.entries(RARC_CODES)) {
    entries.push({
      kind: 'RARC',
      code,
      displayCode: code,
      label: desc,
      action: 'Pair with claim CARC code to identify missing field, LCD/NCD policy, or resubmission rule.',
      bucket: 'Remittance Remark'
    });
  }
  for (const [code, meta] of Object.entries(PLB_REASON_CODES)) {
    entries.push({
      kind: 'PLB',
      code,
      displayCode: `PLB ${code}`,
      label: meta.label,
      action: meta.desc,
      bucket: 'Provider-Level EFT'
    });
  }
  return entries;
}

export function searchCodeDirectory(query = '', kind = 'ALL') {
  const normalizedKind = String(kind || 'ALL').trim().toUpperCase();
  const raw = String(query || '').trim().toUpperCase();
  const stripped = raw.replace(/^(CO|PR|OA|PI|CR|CARC|PLB)[-\s]+/, '');
  const entries = getAllCodeDirectoryEntries();
  return entries.filter((item) => {
    if (normalizedKind !== 'ALL' && item.kind !== normalizedKind) return false;
    if (!raw) return true;
    const hay = `${item.kind} ${item.code} ${item.displayCode} ${item.label} ${item.action} ${item.bucket}`.toUpperCase();
    return hay.includes(raw) || (stripped && hay.includes(stripped));
  });
}
