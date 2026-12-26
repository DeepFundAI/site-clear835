// Exact integer-cent currency arithmetic to eliminate IEEE-754 floating-point drift.

/**
 * Parse a decimal currency string (e.g. "1234.56", "-42.5", ".75", "100")
 * strictly into integer cents without using floating-point multiplication.
 * Returns { ok: boolean, cents: number, raw: string }.
 */
export function parseCentsStrict(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return { ok: true, cents: 0, raw: '' };
  const match = raw.match(/^([+-])?(\d*)(?:\.(\d*))?$/);
  if (!match) return { ok: false, cents: 0, raw };
  const sign = match[1] === '-' ? -1 : 1;
  const wholeStr = match[2] || '';
  const fracStr = match[3] || '';
  if (!wholeStr && !fracStr) return { ok: false, cents: 0, raw };

  const whole = wholeStr ? Number.parseInt(wholeStr, 10) : 0;
  if (!Number.isSafeInteger(whole)) return { ok: false, cents: 0, raw };

  let fracCents = 0;
  if (fracStr.length === 0) {
    fracCents = 0;
  } else if (fracStr.length === 1) {
    fracCents = Number.parseInt(fracStr, 10) * 10;
  } else if (fracStr.length === 2) {
    fracCents = Number.parseInt(fracStr, 10);
  } else {
    // Half-away-from-zero rounding if a payer sends 3+ decimal places.
    const firstTwo = Number.parseInt(fracStr.slice(0, 2), 10);
    const third = Number.parseInt(fracStr[2], 10);
    fracCents = firstTwo + (third >= 5 ? 1 : 0);
  }

  const total = sign * (whole * 100 + fracCents);
  if (!Number.isSafeInteger(total)) return { ok: false, cents: 0, raw };
  return { ok: true, cents: total === 0 ? 0 : total, raw };
}

export function formatUsd(cents) {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const dollars = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  const withCommas = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}$${withCommas}.${rem}`;
}

export function formatPlainDecimal(cents) {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const dollars = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}${dollars}.${rem}`;
}

export function formatX12Date(raw) {
  const s = String(raw ?? '').trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (/^\d{6}$/.test(s)) return `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}`;
  return s || '—';
}
