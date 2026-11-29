import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModelCostComparison } from '@/components/token-trim/ModelCostComparison';
import { send } from '@/services/data';

jest.mock('@/services/data', () => ({ send: jest.fn() }));
const mockSend = send as jest.MockedFunction<typeof send>;

const response = {
  lowest_cost_model: 'gpt-4o-mini',
  rows: [
    { provider: 'openai', model: 'gpt-4o', input_price_per_1k: 0.0025, output_price_per_1k: 0.01, currency: 'USD', original_cost: 0.015, optimized_cost: 0.0125, savings: 0.0025, savings_percent: 16.67, available: true, unavailable_reason: null },
    { provider: 'openai', model: 'gpt-4o-mini', input_price_per_1k: 0.00015, output_price_per_1k: 0.0006, currency: 'USD', original_cost: 0.0009, optimized_cost: 0.00075, savings: 0.00015, savings_percent: 16.67, available: true, unavailable_reason: null },
    { provider: 'anthropic', model: 'claude-unverified', input_price_per_1k: null, output_price_per_1k: null, currency: null, original_cost: null, optimized_cost: null, savings: null, savings_percent: null, available: false, unavailable_reason: 'Pricing unavailable' },
  ],
};

function renderComparison() {
  return render(<ModelCostComparison originalInputTokens={1000} optimizedInputTokens={800} predictedOutputTokens={100} />);
}

describe('ModelCostComparison', () => {
  beforeEach(() => mockSend.mockResolvedValue(response));

  it('retrieves Cost Engine comparisons only after the details are opened', async () => {
    const user = userEvent.setup();
    renderComparison();
    expect(mockSend).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Compare All Supported LLMs' }));
    expect(await screen.findByText(/Costs use the Cost Engine/)).toBeInTheDocument();
    expect(mockSend).toHaveBeenCalledWith('post', '/models/compare-costs', {
      original_input_tokens: 1000, optimized_input_tokens: 800, predicted_output_tokens: 100,
    });
    expect(screen.getByRole('row', { name: /openai gpt-4o-mini/i })).toHaveTextContent('Lowest cost');
  });

  it('keeps unavailable pricing visible and out of the lowest-cost calculation', async () => {
    const user = userEvent.setup();
    renderComparison();
    await user.click(screen.getByRole('button', { name: 'Compare All Supported LLMs' }));
    expect(await screen.findByText('Pricing unavailable')).toBeInTheDocument();
    expect(screen.getByText('Models compared').parentElement).toHaveTextContent('2');
    const modelCells = within(screen.getByRole('table')).getAllByRole('row').slice(1)
      .map((row) => within(row).getAllByRole('cell')[1].textContent);
    expect(modelCells).toEqual(['gpt-4o-miniLowest cost', 'gpt-4o', 'claude-unverified']);
  });
});
