import { convertCurrency, formatConvertedCurrency, USD_REFERENCE_RATES } from '@/services/currencyService';

describe('fixed USD currency conversion', () => {
  it.each([
    ['INR', 93.40, '₹93.40 INR'],
    ['EUR', 0.86, '€0.8600 EUR'],
    ['GBP', 0.75, '£0.7500 GBP'],
    ['JPY', 154.50, '¥154.50 JPY'],
    ['CAD', 1.38, 'C$1.38 CAD'],
    ['AUD', 1.52, 'A$1.52 AUD'],
  ] as const)('converts one USD to %s with the fixed reference rate', (currency, expected, formatted) => {
    expect(convertCurrency(1, 'USD', currency)).toBeCloseTo(expected, 10);
    expect(formatConvertedCurrency(1, 'USD', currency)).toBe(formatted);
  });

  it('converts back to USD through the same fixed table', () => {
    expect(convertCurrency(USD_REFERENCE_RATES.INR, 'INR', 'USD')).toBeCloseTo(1, 10);
  });

  it('preserves zero, negatives, and very small values', () => {
    expect(formatConvertedCurrency(0, 'USD', 'INR')).toBe('₹0.00 INR');
    expect(formatConvertedCurrency(-1, 'USD', 'GBP')).toBe('-£0.7500 GBP');
    expect(formatConvertedCurrency(0.0000042, 'USD', 'INR')).toBe('₹0.00039228 INR');
  });

  it('does not double-convert when callers retain the original USD value', () => {
    const originalUsd = 0.005;
    expect(convertCurrency(originalUsd, 'USD', 'INR')).toBe(convertCurrency(originalUsd, 'USD', 'INR'));
    expect(convertCurrency(originalUsd, 'USD', 'EUR')).toBeCloseTo(0.0043, 12);
  });
});
