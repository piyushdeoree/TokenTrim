import { renderHook, waitFor } from '@testing-library/react';
import { load } from '@/services/data';
import { useModelPricing } from '@/hooks/useModelPricing';

jest.mock('@/services/data', () => ({ load: jest.fn() }));

const mockLoad = load as jest.MockedFunction<typeof load>;
const pricing = {
  model: 'gpt-4o-mini', provider: 'openai', input_price_per_1k: 0.00015,
  output_price_per_1k: 0.0006, currency: 'USD', pricing_status: 'manual_unverified' as const,
  pricing_version: 1, source_url: null, last_verified: null, context_window: 128000,
};

describe('useModelPricing currency mapping', () => {
  beforeEach(() => {
    mockLoad.mockReset();
    mockLoad.mockImplementation(async (path) => path === '/models/pricing' ? [pricing] : []);
  });

  it('preserves the API currency while mapping pricing to the frontend model', async () => {
    const { result } = renderHook(() => useModelPricing());
    await waitFor(() => expect(result.current.state.status).toBe('success'));
    if (result.current.state.status !== 'success') throw new Error('Expected pricing to load');
    expect(result.current.state.data[0]).toMatchObject({ model: 'gpt-4o-mini', currency: 'USD', input: 0.15, output: 0.6 });
  });

  it.each(['4', '', 'ZZZ', null, undefined])('reports malformed API currency %s without crashing', async (currency) => {
    mockLoad.mockImplementation(async (path) => path === '/models/pricing'
      ? [{ ...pricing, currency }]
      : []);
    const { result } = renderHook(() => useModelPricing());
    await waitFor(() => expect(result.current.state.status).toBe('error'));
    if (result.current.state.status !== 'error') throw new Error('Expected pricing validation to fail');
    expect(result.current.state.message).toContain('invalid currency code for gpt-4o-mini');
  });
});
