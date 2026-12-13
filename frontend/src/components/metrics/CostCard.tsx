import { MetricCard } from './MetricCard';
import { useCurrency } from '@/context/CurrencyContext';
export const CostCard = (p: { label: string; value: number; hint?: string }) => {
  const { format } = useCurrency();
  return <MetricCard {...p} value={format(p.value)} />;
};
