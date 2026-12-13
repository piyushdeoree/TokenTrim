import { fmtCurrency } from '@/utils/format';

/** Fixed reference rates for one USD. Backend and Cost Engine amounts remain USD. */
export const USD_REFERENCE_RATES = {
  USD: 1.00,
  INR: 93.40,
  EUR: 0.86,
  GBP: 0.75,
  JPY: 154.50,
  CAD: 1.38,
  AUD: 1.52,
} as const;

export type CurrencyRateCode = keyof typeof USD_REFERENCE_RATES;

function rateFor(currency: string): number | null {
  const normalized = currency.trim().toUpperCase() as CurrencyRateCode;
  return USD_REFERENCE_RATES[normalized] ?? null;
}

/** Converts through fixed USD reference rates. UI callers retain original USD values. */
export function convertCurrency(amount: number | null | undefined, fromCurrency = 'USD', toCurrency = 'USD'): number | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  const fromRate = rateFor(fromCurrency);
  const toRate = rateFor(toCurrency);
  if (fromRate == null || toRate == null) return null;
  const originalUsd = amount / fromRate;
  const converted = originalUsd * toRate;
  return Number.isFinite(converted) ? converted : null;
}

export function formatConvertedCurrency(amount: number | null | undefined, fromCurrency = 'USD', toCurrency = 'INR'): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  const converted = convertCurrency(amount, fromCurrency, toCurrency);
  return converted == null ? 'Currency unavailable' : fmtCurrency(converted, toCurrency);
}
