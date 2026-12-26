// Clear835 v1.0.1 Free Preview configuration.
// Strictly locked to "free_preview" — zero external checkout links, zero network calls.
window.CLEAR835_CHECKOUT_CONFIG = Object.freeze({
  launchPhase: 'free_preview',
  productName: 'Clear835',
  tagline: '100% Offline X12 835 ERA & PLB/EFT Reconciliation Workbench',
  domain: 'https://clear835.deepfundai.com',
  supportEmail: 'support@deepfundai.com',
  freeTier: {
    maxFilesPerSession: 1,
    allowFullReconciliationPreview: true,
    allowSyntheticSamples: true,
    allowCsvExportInFreePreview: true
  },
  plannedLifetimePricing: {
    soloLifetimeUsd: 19.9,
    clinicLifetimeUsd: 29.0,
    billing: 'one_time_lifetime',
    checkoutEnabled: false,
    competitorAnchorNote: 'One-time offline license vs. $228–$240/yr recurring web subscriptions.'
  },
  legalDisclaimer:
    '100% Client-Side Generic X12 Format Parser · Zero Upload · Not a HIPAA Business Associate / No BAA or Medical/Legal Advice.'
});
