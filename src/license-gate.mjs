// Clear835 free-tier threshold evaluator (pure logic, zero DOM/network dependencies).
// Enforces freeTier.maxFilesPerSession (default 1) for real uploaded EDI files and batch EOB printing
// ONLY when checkoutEnabled === true and no valid offline ECDSA P-256 license is active.

export const DEFAULT_MAX_FREE_FILES = 1;
export const DEFAULT_MAX_FREE_CLAIMS = 5;

export function isClear835CheckoutEnabled(cfg) {
  return Boolean(cfg && (cfg.checkoutEnabled === true || cfg.plannedLifetimePricing?.checkoutEnabled === true));
}

export function getMaxFreeFiles(cfg) {
  const raw = cfg?.freeTier?.maxFilesPerSession;
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_MAX_FREE_FILES;
}

export function getMaxFreeClaims(cfg) {
  const raw = cfg?.freeTier?.maxClaimsPerExport;
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_MAX_FREE_CLAIMS;
}

export function evaluateClear835CsvExportGate({
  checkoutEnabled = false,
  licenseActive = false,
  realFileCount = 0,
  claimCount = 0,
  maxFilesPerSession = DEFAULT_MAX_FREE_FILES,
  maxClaimsPerExport = DEFAULT_MAX_FREE_CLAIMS,
  exportKind = 'quickbooks_csv'
} = {}) {
  const fileLimit = Number.isInteger(maxFilesPerSession) && maxFilesPerSession > 0 ? maxFilesPerSession : DEFAULT_MAX_FREE_FILES;
  const claimLimit = Number.isInteger(maxClaimsPerExport) && maxClaimsPerExport > 0 ? maxClaimsPerExport : DEFAULT_MAX_FREE_CLAIMS;
  if (!checkoutEnabled) {
    return { allowed: true, truncated: false, maxExportClaims: null, reason: 'free_preview', realFileCount, claimCount };
  }
  if (licenseActive) {
    return { allowed: true, truncated: false, maxExportClaims: null, reason: 'licensed', realFileCount, claimCount };
  }
  if (realFileCount === 0) {
    return { allowed: true, truncated: false, maxExportClaims: null, reason: 'synthetic_sample', realFileCount, claimCount };
  }
  const label = exportKind === 'denials_csv' ? 'Denials Appeal CSV' : 'QuickBooks CSV';
  if (realFileCount > fileLimit) {
    return {
      allowed: false,
      truncated: false,
      maxExportClaims: null,
      reason: 'multi_file_export_locked',
      realFileCount,
      claimCount,
      message: `Multi-file batch ${label} export (${realFileCount} real files) requires a one-time offline license ($19.90 Solo / $29.00 Clinic Team).`
    };
  }
  if (claimCount <= claimLimit) {
    return { allowed: true, truncated: false, maxExportClaims: null, reason: 'within_free_claim_limit', realFileCount, claimCount };
  }
  const remainingClaims = claimCount - claimLimit;
  return {
    allowed: true,
    truncated: true,
    maxExportClaims: claimLimit,
    remainingClaims,
    reason: 'single_file_claims_truncated',
    realFileCount,
    claimCount,
    message: `Free tier exports the first ${claimLimit} claims from a single real EDI file (${remainingClaims} more hidden). Unlock unlimited claims & multi-file batch ${label} exports — $19.90 once.`
  };
}

export function countRealFiles(files = []) {
  let n = 0;
  for (const f of files) {
    if (f && !f.isSynthetic) n += 1;
  }
  return n;
}

export function evaluateClear835IntakeGate({
  checkoutEnabled = false,
  licenseActive = false,
  existingRealCount = 0,
  incomingRealCount = 0,
  maxFilesPerSession = DEFAULT_MAX_FREE_FILES
} = {}) {
  const limit = Number.isInteger(maxFilesPerSession) && maxFilesPerSession > 0 ? maxFilesPerSession : DEFAULT_MAX_FREE_FILES;
  if (!checkoutEnabled) {
    return { allowed: true, acceptCount: incomingRealCount, blockedCount: 0, reason: 'free_preview', maxFilesPerSession: limit };
  }
  if (licenseActive) {
    return { allowed: true, acceptCount: incomingRealCount, blockedCount: 0, reason: 'licensed', maxFilesPerSession: limit };
  }
  if (existingRealCount + incomingRealCount <= limit) {
    return { allowed: true, acceptCount: incomingRealCount, blockedCount: 0, reason: 'within_free_limit', maxFilesPerSession: limit };
  }
  const acceptCount = Math.max(0, limit - existingRealCount);
  const blockedCount = Math.max(0, incomingRealCount - acceptCount);
  return {
    allowed: false,
    acceptCount,
    blockedCount,
    reason: 'file_limit_exceeded',
    maxFilesPerSession: limit,
    message: `Free tier allows ${limit} real EDI file per session (all 4 synthetic zero-PHI samples remain unlimited). Unlock a one-time offline license to merge multiple real files.`
  };
}

export function evaluateClear835BatchPrintGate({
  checkoutEnabled = false,
  licenseActive = false,
  realFileCount = 0,
  claimIndex = null
} = {}) {
  if (claimIndex !== null && claimIndex !== undefined) {
    return { allowed: true, reason: 'single_claim_eob' };
  }
  if (!checkoutEnabled) {
    return { allowed: true, reason: 'free_preview' };
  }
  if (licenseActive) {
    return { allowed: true, reason: 'licensed' };
  }
  if (realFileCount === 0) {
    return { allowed: true, reason: 'synthetic_sample' };
  }
  return {
    allowed: false,
    reason: 'batch_eob_locked',
    message: 'Batch EOB printing for real EDI remittances requires a one-time offline license. Single-claim EOB printing and synthetic demos remain free.'
  };
}
