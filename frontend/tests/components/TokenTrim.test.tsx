import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TokenTrimPage from '@/pages/index';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/', push: jest.fn(), replace: jest.fn() }) }));
jest.mock('@/hooks/useModelPricing', () => ({ useModelPricing: () => ({ state: { status: 'success', data: [
  { model: 'gpt-4o', provider: 'openai', input: 2.5, output: 10, context: 128000, currency: 'USD',
    pricingStatus: 'manual_unverified', pricingVersion: 1, sourceUrl: null, lastVerified: null },
] }, reload: jest.fn() }) }));
jest.mock('@/services/promptService', () => ({ analyzePrompt: jest.fn(() => new Promise((resolve) => setTimeout(() => resolve({
  prompt_id: 1, original_tokens: 12, optimized_tokens: 8, tokens_saved: 4, reduction_percentage: 33.33,
  predicted_output_tokens: 12, estimated_cost: 0.00015, potential_saving: 0.00005,
  pricing_status: 'manual_unverified', pricing_version: 1, pricing_source_url: null,
  issues: [], suggestions: ['Remove repeated wording'], optimized_prompt: 'Summarize this.',
}), 40))) }));

describe('Token Trim page', () => {
  it('shows validation errors on empty submit', async () => {
    const user = userEvent.setup(); render(<TokenTrimPage />);
    await user.click(screen.getByRole('button', { name: 'Analyze prompt' }));
    expect(screen.getByText('Enter a prompt to analyze.')).toBeInTheDocument();
    expect(screen.getByText('Select a model.')).toBeInTheDocument();
  });
  it('submits, shows loading, then renders results', async () => {
    const user = userEvent.setup(); render(<TokenTrimPage />);
    await user.type(screen.getByLabelText('Original prompt'), 'Please summarize the following document very clearly.');
    await screen.findByRole('option', { name: 'gpt-4o' });
    await user.selectOptions(screen.getByLabelText('Model'), 'gpt-4o');
    await user.click(screen.getByRole('button', { name: 'Analyze prompt' }));
    expect(await screen.findByText('Analyzing prompt...')).toBeInTheDocument();
    expect(await screen.findByText('Analysis completed.', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText('Detected issues')).toBeInTheDocument();
    expect(screen.getByText('Tokens saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy optimized prompt' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });
});
