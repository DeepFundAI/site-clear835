// Clear835 v1.1.1 Live & Plan A2 Offline License configuration.
// Zero external network calls enforced via CSP connect-src 'none'; offline ECDSA P-256 verification.
window.CLEAR835_CHECKOUT_CONFIG = Object.freeze({
  launchPhase: 'live',
  productName: 'Clear835',
  tagline: '100% Offline X12 835 ERA & PLB/EFT Reconciliation Workbench',
  domain: 'https://clear835.deepfundai.com',
  supportEmail: 'support@deepfundai.com',
  checkoutEnabled: true,
  freeTier: {
    maxFilesPerSession: 1,
    maxClaimsPerExport: 5,
    allowFullReconciliationPreview: true,
    allowSyntheticSamples: true,
    allowCsvExportInFreePreview: true
  },
  offlineLicense: {
    appId: 'clear835',
    storageKey: 'clear835_offline_license_v1',
    activationPortalUrl: 'https://activate.deepfundai.com/?app=clear835',
    allowedTiers: ['solo_biller', 'clinic_team'],
    publicKeyJwk: {'kty': 'EC', 'crv': 'P-256', 'x': 'QainosOhWY0-C6ykAXYL5Fa6M4jjTGDImuq1W4ZQPfQ', 'y': 'UQRqr0aWhjx1SHDRprtNvep7C2G9tpAijxnp6jDQu-4'}
  },
  plannedLifetimePricing: {
    soloLifetimeUsd: 19.9,
    clinicLifetimeUsd: 29.0,
    soloCheckoutUrl: 'https://www.creem.io/product/prod_14zQP4odpAtkWa34acxX10',
    clinicCheckoutUrl: 'https://www.creem.io/product/prod_3i0cuhy2nFE7akZCkoEoby',
    billing: 'one_time_lifetime',
    checkoutEnabled: true,
    competitorAnchorNote: 'One-time offline license vs. $228–$240/yr recurring web subscriptions.'
  },
  legalDisclaimer:
    '100% Client-Side Generic X12 Format Parser · Zero Upload · Not a HIPAA Business Associate / No BAA or Medical/Legal Advice.'
});
