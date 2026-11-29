import { render } from '@testing-library/react';
import { CostChart } from '@/components/charts/CostChart';

const mockChartCard = jest.fn();
jest.mock('@/components/charts/ChartCard', () => ({
  ChartCard: (props: { formatValue: (value: number) => string }) => {
    mockChartCard(props);
    return null;
  },
}));

it('does not forward Recharts tick indexes as currency codes', () => {
  render(<CostChart data={[]} />);
  const formatter = mockChartCard.mock.calls[0][0].formatValue;
  expect(formatter(0.0000018, 4)).toBe('$0.0000018');
});
