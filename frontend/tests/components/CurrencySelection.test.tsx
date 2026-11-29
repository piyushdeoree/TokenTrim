import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CurrencyProvider } from '@/context/CurrencyContext';
import { CurrencySelector } from '@/components/ui/CurrencySelector';
import { CostCard } from '@/components/metrics/CostCard';
import { SavingsCard } from '@/components/metrics/SavingsCard';

const setup = () => render(<CurrencyProvider><div><CurrencySelector /><CostCard label="Dashboard cost" value={1.25} /><SavingsCard label="Savings amount" value={1.25} /></div></CurrencyProvider>);

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

it('defaults to INR and converts displayed monetary values when the selector changes', async () => {
  const user = userEvent.setup();
  setup();
  const selector = screen.getByRole('combobox', { name: 'Display currency' });
  expect(selector).toHaveValue('INR');
  expect(screen.getAllByText('₹116.75 INR')).toHaveLength(2);

  const currencies = [
    ['USD', '$1.25 USD'], ['EUR', '€1.075 EUR'], ['GBP', '£0.9375 GBP'],
    ['JPY', '¥193.125 JPY'], ['CAD', 'C$1.725 CAD'], ['AUD', 'A$1.90 AUD'], ['INR', '₹116.75 INR'],
  ] as const;
  for (const [code, formattedAmount] of currencies) {
    await user.selectOptions(selector, code);
    expect(selector).toHaveValue(code);
    expect(screen.getAllByText(formattedAmount)).toHaveLength(2);
    expect(localStorage.getItem('tokentrim:display-currency')).toBe(code);
  }
});
