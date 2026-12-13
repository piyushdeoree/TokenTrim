import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TokenTrimPage from '@/pages/index';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/', push: jest.fn(), replace: jest.fn() }) }));
jest.mock('@/services/promptService', () => ({ analyzePrompt: jest.fn().mockRejectedValue(new Error('boom')) }));
jest.mock('@/hooks/useModelPricing', () => ({ useModelPricing: () => ({ state: { status: 'success', data: [
  { model: 'gpt-4o', provider: 'openai', input: 2.5, output: 10, context: 128000, currency: 'USD',
    pricingStatus: 'manual_unverified', pricingVersion: 1, sourceUrl: null, lastVerified: null },
] }, reload: jest.fn() }) }));

it('shows an error message when the API fails', async () => {
  const user = userEvent.setup(); render(<TokenTrimPage />);
  await user.type(screen.getByLabelText('Original prompt'), 'Some prompt');
  await screen.findByRole('option', { name: 'gpt-4o' });
  await user.selectOptions(screen.getByLabelText('Model'), 'gpt-4o');
  await user.click(screen.getByRole('button', { name: 'Analyze prompt' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to analyze prompt. Please try again.');
});
