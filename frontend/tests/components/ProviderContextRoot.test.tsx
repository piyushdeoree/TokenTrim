import { render, screen } from '@testing-library/react';
import type { AppProps } from 'next/app';
import App from '@/pages/_app';
import ProvidersPage from '@/pages/providers';

const mockRouter = { pathname: '/providers', query: {}, push: jest.fn(), replace: jest.fn() };
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/hooks/useActivity', () => ({ useActivity: () => ({ state: { status: 'success', data: [] }, reload: jest.fn(), setState: jest.fn() }) }));
jest.mock('@/services/byok/providerCredentialService', () => ({
  listProviderConnections: jest.fn().mockResolvedValue([]),
  connectProvider: jest.fn(),
  disconnectProvider: jest.fn(),
  testProviderConnection: jest.fn(),
}));

describe('ProviderContext application hierarchy', () => {
  beforeEach(() => {
    localStorage.setItem('token', 'test-token');
    localStorage.setItem('user', JSON.stringify({ name: 'Tester', email: 'tester@example.com' }));
  });

  afterEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  it('renders the dedicated BYOK Provider page inside ProviderProvider', async () => {
    const props = { Component: ProvidersPage, pageProps: {}, router: {} } as unknown as AppProps;
    render(<App {...props} />);
    expect(await screen.findByRole('heading', { name: 'Provider connections' })).toBeInTheDocument();
    expect(screen.getByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('Google Gemini')).toBeInTheDocument();
    expect(screen.getByText('Anthropic Claude')).toBeInTheDocument();
  });
});
