import { createBackendAdapter } from '@/services/byok/backendAdapter';
import { apiClient } from '@/services/apiClient';

jest.mock('@/services/apiClient', () => ({
  apiClient: {
    get: jest.fn(),
    request: jest.fn(),
  },
  toMessage: jest.fn((err: any) => err?.message || 'Error occurred'),
}));

describe('BYOK Real Backend Adapter', () => {
  const adapter = createBackendAdapter();
  const mockGet = apiClient.get as jest.Mock;
  const mockRequest = apiClient.request as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists connected providers from /provider-credentials', async () => {
    mockGet.mockResolvedValueOnce({
      data: [
        { provider: 'openai', masked_key: '••••1234', status: 'connected', created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z' },
        { provider: 'gemini', masked_key: '••••5678', status: 'invalid', created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z' },
      ],
    });

    const connections = await adapter.listProviders();
    expect(mockGet).toHaveBeenCalledWith('/provider-credentials');
    expect(connections).toEqual([
      { provider: 'openai', status: 'connected', connectedAt: '2026-11-19T00:00:00Z', maskedKey: '••••1234' },
      { provider: 'gemini', status: 'disconnected', connectedAt: '2026-11-19T00:00:00Z', maskedKey: '••••5678' },
    ]);
  });

  it('connects a new provider via POST /provider-credentials/{provider}', async () => {
    mockRequest.mockResolvedValueOnce({
      data: { provider: 'openai', masked_key: '••••1234', status: 'connected', created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z' },
    });

    const res = await adapter.connectProvider({ provider: 'openai', apiKey: 'sk-test-real-key-1234' });
    expect(mockRequest).toHaveBeenCalledWith({
      method: 'post',
      url: '/provider-credentials/openai',
      data: { api_key: 'sk-test-real-key-1234' },
    });
    expect(res).toEqual({
      provider: 'openai',
      status: 'connected',
      connectedAt: '2026-11-19T00:00:00Z',
      maskedKey: '••••1234',
    });
  });

  it('replaces an existing provider via PUT when POST returns 409 Conflict', async () => {
    mockRequest
      .mockRejectedValueOnce({ response: { status: 409 } })
      .mockResolvedValueOnce({
        data: { provider: 'openai', masked_key: '••••5678', status: 'connected', created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z' },
      });

    const res = await adapter.connectProvider({ provider: 'openai', apiKey: 'sk-test-replacement-5678' });
    expect(mockRequest).toHaveBeenNthCalledWith(1, {
      method: 'post',
      url: '/provider-credentials/openai',
      data: { api_key: 'sk-test-replacement-5678' },
    });
    expect(mockRequest).toHaveBeenNthCalledWith(2, {
      method: 'put',
      url: '/provider-credentials/openai',
      data: { api_key: 'sk-test-replacement-5678' },
    });
    expect(res.maskedKey).toBe('••••5678');
  });

  it('disconnects a provider via DELETE /provider-credentials/{provider}', async () => {
    mockRequest.mockResolvedValueOnce({ data: null });
    await adapter.disconnectProvider('openai');
    expect(mockRequest).toHaveBeenCalledWith({
      method: 'delete',
      url: '/provider-credentials/openai',
      data: undefined,
    });
  });

  it('tests provider connection via POST /provider-credentials/{provider}/test', async () => {
    mockRequest.mockResolvedValueOnce({
      data: { provider: 'gemini', status: 'connected' },
    });
    const res = await adapter.testProvider('gemini');
    expect(mockRequest).toHaveBeenCalledWith({
      method: 'post',
      url: '/provider-credentials/gemini/test',
      data: undefined,
    });
    expect(res.success).toBe(true);
    expect(res.message).toContain('verified successfully');
  });

  it('lists provider models via GET /provider-credentials/{provider}/models', async () => {
    mockGet.mockResolvedValueOnce({
      data: { provider: 'gemini', models: ['gemini-1.5-flash', 'gemini-1.5-pro'] },
    });
    const models = await adapter.listModels('gemini');
    expect(mockGet).toHaveBeenCalledWith('/provider-credentials/gemini/models');
    expect(models).toEqual([
      { id: 'gemini-1.5-flash', name: 'gemini-1.5-flash', provider: 'gemini', availability: 'live' },
      { id: 'gemini-1.5-pro', name: 'gemini-1.5-pro', provider: 'gemini', availability: 'live' },
    ]);
  });

  it('executes prompt through backend /executions returning real provider response, usage, and cost', async () => {
    mockRequest.mockResolvedValueOnce({
      data: {
        execution_id: 'exec-1234',
        provider: 'gemini',
        model: 'gemini-1.5-flash',
        response: 'Real model response from Gemini',
        usage: { input_tokens: 120, output_tokens: 45, total_tokens: 165 },
        cost: { amount: 0.0001485, currency: 'USD', status: 'available', reason: null },
        duration_ms: 642,
        status: 'completed',
      },
    });

    const result = await adapter.executePrompt({
      prompt: 'Hello world',
      provider: 'gemini',
      model: 'gemini-1.5-flash',
    });

    expect(mockRequest).toHaveBeenCalledWith({
      method: 'post',
      url: '/executions',
      data: {
        provider: 'gemini',
        model: 'gemini-1.5-flash',
        optimized_prompt: 'Hello world',
        max_output_tokens: 1024,
      },
    });

    expect(result.isDemo).toBe(false);
    expect(result.id).toBe('exec-1234');
    expect(result.response).toBe('Real model response from Gemini');
    expect(result.usage).toEqual({ inputTokens: 120, outputTokens: 45, totalTokens: 165 });
    expect(result.actualCost).toEqual({ amount: 0.0001485, currency: 'USD' });
    expect(result.durationMs).toBe(642);
  });

  it('preserves unavailable actual cost when pricing is not verified', async () => {
    mockRequest.mockResolvedValueOnce({
      data: {
        execution_id: 'exec-5678',
        provider: 'gemini',
        model: 'gemini-1.5-flash-8b',
        response: 'Real model response',
        usage: { input_tokens: 100, output_tokens: 50, total_tokens: 150 },
        cost: { amount: null, currency: 'USD', status: 'unavailable', reason: 'pricing_unavailable' },
        duration_ms: 500,
        status: 'completed',
      },
    });

    const result = await adapter.executePrompt({
      prompt: 'Test prompt',
      provider: 'gemini',
      model: 'gemini-1.5-flash-8b',
    });

    expect(result.actualCost.amount).toBeNull();
    expect(result.actualCost.currency).toBe('USD');
    expect(result.isDemo).toBe(false);
  });
});
