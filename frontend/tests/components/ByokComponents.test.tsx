import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProviderCredentialsManager } from '@/components/byok/ProviderCredentialsManager';
import { ByokExecutionPanel } from '@/components/byok/ByokExecutionPanel';
import * as byokService from '@/services/byokService';

jest.mock('@/services/byokService', () => ({
  getSupportedProviders: jest.fn(),
  getConnectedCredentials: jest.fn(),
  connectProvider: jest.fn(),
  testProviderConnection: jest.fn(),
  getProviderModels: jest.fn(),
  disconnectProvider: jest.fn(),
  executePrompt: jest.fn(),
}));

describe('ProviderCredentialsManager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (byokService.getSupportedProviders as jest.Mock).mockResolvedValue([
      { provider: 'openai', display_name: 'OpenAI' },
      { provider: 'gemini', display_name: 'Google Gemini' },
      { provider: 'anthropic', display_name: 'Anthropic Claude' },
    ]);
  });

  it('renders provider list with statuses', async () => {
    (byokService.getConnectedCredentials as jest.Mock).mockResolvedValue([
      {
        provider: 'openai',
        masked_key: '...1234',
        status: 'connected',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        last_validated_at: '2026-01-02T00:00:00Z',
      },
    ]);

    render(<ProviderCredentialsManager />);

    expect(await screen.findByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('...1234')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Test Connection' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();

    expect(screen.getByText('Google Gemini')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Connect Key' })).toHaveLength(2);
  });

  it('connects a new provider key via modal', async () => {
    (byokService.getConnectedCredentials as jest.Mock).mockResolvedValue([]);
    (byokService.connectProvider as jest.Mock).mockResolvedValue({
      provider: 'openai',
      masked_key: '...5678',
      status: 'connected',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    const user = userEvent.setup();
    render(<ProviderCredentialsManager />);

    const connectBtns = await screen.findAllByRole('button', { name: 'Connect Key' });
    await user.click(connectBtns[0]); // Click OpenAI connect

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('API Key'), 'sk-new-valid-api-key-123456');

    // The submit button in the modal
    const submitBtn = within(dialog).getByRole('button', { name: 'Connect Key' });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(byokService.connectProvider).toHaveBeenCalledWith('openai', 'sk-new-valid-api-key-123456');
    });
  });
});

describe('ByokExecutionPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('displays empty state when no providers connected', async () => {
    (byokService.getConnectedCredentials as jest.Mock).mockResolvedValue([]);

    render(
      <ByokExecutionPanel
        optimizedPrompt="Summarize this doc"
        estimatedCost={0.0025}
        estimatedCurrency="USD"
      />
    );

    expect(
      await screen.findByText(/No LLM provider keys connected/i)
    ).toBeInTheDocument();
  });

  it('renders provider and models, and executes prompt successfully', async () => {
    (byokService.getConnectedCredentials as jest.Mock).mockResolvedValue([
      {
        provider: 'openai',
        masked_key: '...1234',
        status: 'connected',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ]);
    (byokService.getProviderModels as jest.Mock).mockResolvedValue(['gpt-4o', 'gpt-4o-mini']);
    (byokService.executePrompt as jest.Mock).mockResolvedValue({
      execution_id: 'exec-999',
      provider: 'openai',
      model: 'gpt-4o',
      response: 'Hello from OpenAI!',
      usage: { input_tokens: 20, output_tokens: 30, total_tokens: 50 },
      cost: { amount: 0.00045, currency: 'USD', status: 'available' },
      duration_ms: 620,
      status: 'completed',
    });

    const user = userEvent.setup();
    render(
      <ByokExecutionPanel
        optimizedPrompt="Optimized prompt text"
        estimatedCost={0.0005}
        estimatedCurrency="USD"
        potentialSaving={0.0002}
      />
    );

    expect(await screen.findByRole('button', { name: /Run on OPENAI/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Run on OPENAI/i }));

    expect(await screen.findByText('Hello from OpenAI!')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument(); // Input tokens
    expect(screen.getByText('30')).toBeInTheDocument(); // Output tokens
    expect(screen.getByText('50')).toBeInTheDocument(); // Total tokens
    expect(screen.getByText('Actual Verified')).toBeInTheDocument();
  });
});
