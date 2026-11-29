import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { convertCurrency, formatConvertedCurrency } from '@/services/currencyService';

export const CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]['code'];
const DEFAULT_CURRENCY: CurrencyCode = 'INR';
const STORAGE_KEY = 'tokentrim:display-currency';
interface CurrencyContextValue {
  currency: CurrencyCode; setCurrency: (currency: CurrencyCode) => void;
  convert: (amount: number | null | undefined, fromCurrency?: string) => number | null;
  format: (amount: number | null | undefined, fromCurrency?: string) => string;
}
const CurrencyContext = createContext<CurrencyContextValue>({
  currency: DEFAULT_CURRENCY, setCurrency: () => {}, convert: () => null, format: () => 'Currency unavailable',
});

export const useCurrency = () => useContext(CurrencyContext);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (CURRENCIES.some((item) => item.code === stored)) setCurrencyState(stored as CurrencyCode);
    } catch {}
  }, []);
  const setCurrency = useCallback((next: CurrencyCode) => {
    setCurrencyState(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  }, []);
  const value = useMemo<CurrencyContextValue>(() => ({
    currency, setCurrency,
    convert: (amount, fromCurrency = 'USD') => convertCurrency(amount, fromCurrency, currency),
    format: (amount, fromCurrency = 'USD') => formatConvertedCurrency(amount, fromCurrency, currency),
  }), [currency, setCurrency]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}
