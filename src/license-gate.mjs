// Clear835 free-tier threshold evaluator (pure logic, zero DOM/network dependencies).
// Enforces freeTier.maxFilesPerSession (default 1) for real uploaded EDI files and batch EOB printing
// ONLY when checkoutEnabled === true and no valid offline ECDSA P-256 license is active.

export const DEFAULT_MAX_FREE_FILES = 1;

export function isClear835CheckoutEnabled(cfg) {
  return Boolean(cfg && (cfg.checkoutEnabled === true || cfg.plannedLifetimePricing?.checkoutEnabled === true));
}

export function getMaxFreeFiles(cfg) {
  const raw = cfg?.freeTier?.maxFilesPerSession;
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_MAX_FREE_FILES;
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
