import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/components/ui/Toast';
import Settings from '@/pages/settings';
const mockRouter = { pathname: '/dashboard', query: {} as Record<string, string>, push: jest.fn(), replace: jest.fn() };
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
const mockUseActivity = jest.fn();
jest.mock('@/hooks/useActivity', () => ({ useActivity: () => mockUseActivity() }));
jest.mock('@/hooks/useModelPricing', () => ({ useModelPricing: () => ({ state: { status: 'success', data: [] } }) }));
jest.mock('@/services/apiClient', () => ({
  apiClient: { get: jest.fn(() => new Promise(() => {})), patch: jest.fn() },
  toMessage: jest.fn(() => 'Unable to load profile.'),
}));
const setup = () => render(<ThemeProvider><AuthProvider><AppLayout><p>content</p></AppLayout></AuthProvider></ThemeProvider>);
const setupSettings = () => render(<ThemeProvider><ToastProvider><AuthProvider><Settings /></AuthProvider></ToastProvider></ThemeProvider>);
beforeEach(() => {
  mockRouter.pathname = '/dashboard'; mockRouter.query = {};
  localStorage.setItem('token', 't'); localStorage.setItem('user', JSON.stringify({ name: 'Tester', email: 't@x.com' }));
  mockUseActivity.mockReturnValue({ state: { status: 'success', data: [{ id: 1, title: 'Summarize quarterly report', project: 'Project history', saved: 12, date: '2026-11-16T10:00:00Z' }] }, reload: jest.fn(), setState: jest.fn() });
});
afterEach(() => { localStorage.clear(); document.documentElement.classList.remove('dark'); jest.clearAllMocks(); });
describe('navigation', () => {
  it('renders all nav items and marks the active page', async () => {
    setup();
    const mainItems = [
      ['Dashboard', '/dashboard'], ['TokenTrim', '/'], ['Projects', '/projects'], ['Team', '/team'],
      ['BYOK Provider', '/providers'], ['API keys', '/api-keys'], ['LLM Plans', '/llm-plans'], ['Settings', '/settings'],
    ];
    for (const [name, href] of mainItems)
      expect(await screen.findByRole('link', { name })).toHaveAttribute('href', href);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(mainItems.map(([name]) => name));
    for (const n of ['Profile', 'Guide', 'About'])
      expect(within(nav).queryByRole('link', { name: n })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Prompt History' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View Recent History/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'View full prompt history' })).toHaveAttribute('href', '/history');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });
  it('keeps Profile, Guide, and About within the Settings interface', () => {
    mockRouter.pathname = '/settings';
    setupSettings();
    const settingsSections = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(within(settingsSections).getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/settings?section=profile');
    expect(within(settingsSections).getByRole('link', { name: 'Guide' })).toHaveAttribute('href', '/settings?section=guide');
    expect(within(settingsSections).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/settings?section=about');
    expect(within(settingsSections).getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });
  it.each([['guide', 'Guide'], ['about', 'About']] as const)('renders %s in the shared Settings layout', (section, heading) => {
    mockRouter.pathname = '/settings'; mockRouter.query = { section };
    setupSettings();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: heading })).toHaveAttribute('aria-current', 'page');
  });
  it('offers a collapsible Settings navigation on mobile', async () => {
    const user = userEvent.setup();
    mockRouter.pathname = '/settings';
    setupSettings();
    const button = screen.getByRole('button', { name: /Settings menu/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });
  it('shows recent history from the existing history data', async () => {
    setup();
    expect(screen.getByText('View Recent History')).toBeInTheDocument();
    expect(screen.getByText(/Project history/)).toBeInTheDocument();
    expect(screen.getByText('Summarize quarterly report')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prompt History' })).not.toBeInTheDocument();
  });
  it('collapses and expands the sidebar', async () => {
    const user = userEvent.setup(); setup();
    const btn = await screen.findByRole('button', { name: 'Toggle sidebar' });
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    await user.click(btn); expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem('sidebarCollapsed')).toBe('1');
  });
  it('opens the mobile menu', async () => {
    const user = userEvent.setup(); setup();
    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    const menus = screen.getAllByRole('navigation', { name: 'Main' });
    const mobileMenu = menus[menus.length - 1];
    expect(within(mobileMenu).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Dashboard', 'TokenTrim', 'Projects', 'Team', 'BYOK Provider', 'API keys', 'LLM Plans', 'Settings',
    ]);
    expect(within(mobileMenu).queryByRole('link', { name: 'Prompt History' })).not.toBeInTheDocument();
  });
  it('toggles and persists the theme', async () => {
    const user = userEvent.setup(); setup();
    await user.click(await screen.findByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
  });
});
