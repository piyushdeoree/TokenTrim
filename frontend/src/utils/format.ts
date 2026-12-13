import { CURRENCIES, type CurrencyCode } from '@/context/CurrencyContext';

export const fmtTokens = (n: number) => (n == null || !Number.isFinite(n) ? '0' : n.toLocaleString());

/** Recognize supported ISO currency identifiers in the current Intl runtime. */
export function isCurrencyCode(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) return false;
  const intlWithCurrencies = Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] };
  if (typeof intlWithCurrencies.supportedValuesOf === 'function') {
    return intlWithCurrencies.supportedValuesOf('currency').includes(value);
  }
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency: value });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export const fmtCurrency = (n: number | null | undefined, currency: CurrencyCode | string = 'INR') => {
  if (n == null || !Number.isFinite(n)) return '—';

  if (!isCurrencyCode(currency)) {
    const invalidCode = currency == null ? '(missing)' : String(currency) || '(empty)';
    return `Invalid currency code: ${invalidCode}`;
  }

  const symbol = CURRENCIES.find((item) => item.code === currency)?.symbol ?? `${currency} `;
  const absolute = Math.abs(n);
  // Keep enough fractional digits to show small savings, then remove only
  // insignificant trailing zeroes (for example, 0.00000420 remains visible).
  const decimals = absolute === 0 || absolute >= 1
    ? 8
    : Math.min(15, Math.max(8, Math.ceil(-Math.log10(absolute)) + 2));
  const minimumDecimals = absolute === 0 ? 2 : absolute < 1 ? (absolute < 0.0001 ? 8 : 4) : 2;
  const [whole, rawFraction = ''] = absolute.toFixed(decimals).split('.');
  let fraction = rawFraction;
  while (fraction.length > minimumDecimals && fraction.endsWith('0')) fraction = fraction.slice(0, -1);
  const normalized = `${whole}.${fraction.padEnd(minimumDecimals, '0')}`;
  return `${n < 0 ? '-' : ''}${symbol}${normalized} ${currency}`;
};

export const fmtPercent = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n === 0) return '0%';
  if (Math.abs(n) < 0.05) return `${n < 0 ? '-' : ''}<0.1%`;
  return `${n.toFixed(1)}%`;
};
