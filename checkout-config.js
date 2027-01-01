// Clear835 v1.1.1 Free Preview & Plan A2 Offline License configuration.
// Strictly locked to "free_preview" — zero external checkout links, zero network calls.
window.CLEAR835_CHECKOUT_CONFIG = Object.freeze({
  launchPhase: 'free_preview',
  productName: 'Clear835',
  tagline: '100% Offline X12 835 ERA & PLB/EFT Reconciliation Workbench',
  domain: 'https://clear835.deepfundai.com',
  supportEmail: 'support@deepfundai.com',
  checkoutEnabled: false,
  freeTier: {
    maxFilesPerSession: 1,
    allowFullReconciliationPreview: true,
    allowSyntheticSamples: true,
    allowCsvExportInFreePreview: true
  },
  offlineLicense: {
    appId: 'clear835',
    storageKey: 'clear835_offline_license_v1',
    activationPortalUrl: 'https://activate.deepfundai.com/?app=clear835',
    allowedTiers: ['solo_biller', 'clinic_team'],
    publicKeyJwk: null
  },
  plannedLifetimePricing: {
    soloLifetimeUsd: 19.9,
    clinicLifetimeUsd: 29.0,
    soloCheckoutUrl: '',
    clinicCheckoutUrl: '',
    billing: 'one_time_lifetime',
    checkoutEnabled: false,
    competitorAnchorNote: 'One-time offline license vs. $228–$240/yr recurring web subscriptions.'
  },
  legalDisclaimer:
    '100% Client-Side Generic X12 Format Parser · Zero Upload · Not a HIPAA Business Associate / No BAA or Medical/Legal Advice.'
});
