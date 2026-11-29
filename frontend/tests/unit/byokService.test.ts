import {
  getSupportedProviders,
  getConnectedCredentials,
  connectProvider,
  testProviderConnection,
  getProviderModels,
  disconnectProvider,
  executePrompt,
} from '@/services/byokService';
import * as dataService from '@/services/data';

jest.mock('@/services/data', () => ({
  load: jest.fn(),
  send: jest.fn(),
}));

describe('byokService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('getSupportedProviders calls GET /providers', async () => {
    const mockProviders = [{ provider: 'openai', display_name: 'OpenAI' }];
    (dataService.load as jest.Mock).mockResolvedValue(mockProviders);

    const result = await getSupportedProviders();
    expect(dataService.load).toHaveBeenCalledWith('/providers');
    expect(result).toEqual(mockProviders);
  });

  it('getConnectedCredentials calls GET /provider-credentials', async () => {
    const mockCreds = [
      {
        provider: 'openai',
        masked_key: '...1234',
        status: 'connected',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ];
    (dataService.load as jest.Mock).mockResolvedValue(mockCreds);

    const result = await getConnectedCredentials();
    expect(dataService.load).toHaveBeenCalledWith('/provider-credentials');
    expect(result).toEqual(mockCreds);
  });

  it('connectProvider calls POST /provider-credentials/{provider} with api_key', async () => {
    const mockRes = {
      provider: 'openai',
      masked_key: '...9999',
      status: 'connected',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    (dataService.send as jest.Mock).mockResolvedValue(mockRes);

    const result = await connectProvider('openai', 'sk-test-key-12345678');
    expect(dataService.send).toHaveBeenCalledWith('post', '/provider-credentials/openai', {
      api_key: 'sk-test-key-12345678',
    });
    expect(result).toEqual(mockRes);
  });

  it('testProviderConnection calls POST /provider-credentials/{provider}/test', async () => {
    const mockRes = {
      provider: 'gemini',
      masked_key: '...abcd',
      status: 'connected',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    (dataService.send as jest.Mock).mockResolvedValue(mockRes);

    const result = await testProviderConnection('gemini');
    expect(dataService.send).toHaveBeenCalledWith('post', '/provider-credentials/gemini/test');
    expect(result).toEqual(mockRes);
  });

  it('getProviderModels calls GET /provider-credentials/{provider}/models', async () => {
    (dataService.load as jest.Mock).mockResolvedValue({
      provider: 'openai',
      models: ['gpt-4o', 'gpt-4o-mini'],
    });

    const result = await getProviderModels('openai');
    expect(dataService.load).toHaveBeenCalledWith('/provider-credentials/openai/models');
    expect(result).toEqual(['gpt-4o', 'gpt-4o-mini']);
  });

  it('disconnectProvider calls DELETE /provider-credentials/{provider}', async () => {
    (dataService.send as jest.Mock).mockResolvedValue(undefined);

    await disconnectProvider('anthropic');
    expect(dataService.send).toHaveBeenCalledWith('delete', '/provider-credentials/anthropic');
  });

  it('executePrompt calls POST /executions', async () => {
    const mockExecution = {
      execution_id: 'exec-123',
      provider: 'openai',
      model: 'gpt-4o',
      response: 'Optimized response from LLM',
      usage: { input_tokens: 15, output_tokens: 25, total_tokens: 40 },
      cost: { amount: 0.0003, currency: 'USD', status: 'available' },
      duration_ms: 450,
      status: 'completed',
    };
    (dataService.send as jest.Mock).mockResolvedValue(mockExecution);

    const req = {
      provider: 'openai' as const,
      model: 'gpt-4o',
      optimized_prompt: 'Trimmed prompt',
    };
    const result = await executePrompt(req);
    expect(dataService.send).toHaveBeenCalledWith('post', '/executions', req);
    expect(result).toEqual(mockExecution);
  });
});
