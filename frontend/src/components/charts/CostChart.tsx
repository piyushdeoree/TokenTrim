import { ChartCard } from './ChartCard';
import type { CurrencyCode } from '@/context/CurrencyContext';
import { useCurrency } from '@/context/CurrencyContext';

export const CostChart = ({ data, currency }: { data: object[]; currency?: CurrencyCode }) => {
  const { format } = useCurrency();
  const formatVal = (value: number) => {
    if (!currency) {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 8,
      }).format(value);
    }
    return format(value);
  };
  return (
    <ChartCard
      title="Cost over time"
      data={data}
      x="day"
      y="cost"
      kind="line"
      currency={currency}
      formatValue={formatVal}
    />
  );
};
