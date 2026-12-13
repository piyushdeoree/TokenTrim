import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useModelPricing } from '@/hooks/useModelPricing';
import { ProfileContent } from './profile';
import { GuideContent } from './guide';
import { AboutContent } from './about';

const SECTIONS = ['profile', 'guide', 'about'] as const;
type SettingsSection = typeof SECTIONS[number];

function isSettingsSection(value: string | string[] | undefined): value is SettingsSection {
  return typeof value === 'string' && (SECTIONS as readonly string[]).includes(value);
}

function SettingsNavigation({ section, onNavigate }: { section: SettingsSection; onNavigate: () => void }) {
  return <nav aria-label="Settings sections" className="flex flex-col gap-1">
    {SECTIONS.map((item) => {
      const active = item === section;
      return <Link key={item} href={{ pathname: '/settings', query: { section: item } }} scroll={false} onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={`rounded-md px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900 dark:focus-visible:outline-btn ${active ? 'bg-btn text-slate-900' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}>{item[0].toUpperCase() + item.slice(1)}</Link>;
    })}
  </nav>;
}

function PreferencesPanel() {
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const toast = useToast();
  const { state } = useModelPricing();
  const [model, setModel] = useState('');
  const [notify, setNotify] = useState(true);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem('settings') ?? '{}');
      setModel(s.model ?? '');
      setNotify(s.notify ?? true);
    } catch {}
  }, []);

  const save = () => {
    try {
      localStorage.setItem('settings', JSON.stringify({ model, notify }));
      toast('Settings saved.');
    } catch {
      toast('Unable to save settings.');
    }
  };

  return <>
      <Card title="Preferences">
        <div className="space-y-3 text-sm">
          <Select label="Default model" value={model} onChange={(event) => setModel(event.target.value)}>
            <option value="">No default</option>
            {state.status === 'success' && state.data.map((m) => <option key={m.model}>{m.model}</option>)}
          </Select>
          <Select label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as 'light' | 'dark')}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Select>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
            Email me when a key nears its usage limit
          </label>
          <Button onClick={save}>Save settings</Button>
        </div>
      </Card>
      <Card title="Account">
        <p className="mb-3 text-sm">Signed in as {user?.email}</p>
        <Button variant="ghost" onClick={logout}>Sign out</Button>
      </Card>
      <Card title="Billing">
        <p className="text-sm">Billing is informational in this project. No payment integration.</p>
      </Card>
    </>;
}

export default function Settings() {
  const router = useRouter();
  const section = isSettingsSection(router.query.section) ? router.query.section : 'profile';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeMobileNav = () => setMobileNavOpen(false);

  return <main className="mx-auto max-w-6xl p-4 lg:p-8">
    <header className="mb-6"><h1 className="text-2xl font-semibold">Settings</h1><p className="mt-1 text-sm opacity-75">Manage your account and learn how to get the most from TokenTrim.</p></header>
    <div className="flex flex-col gap-5 md:flex-row">
      <aside className="shrink-0 md:w-52" aria-label="Settings navigation">
        <button type="button" className="flex w-full items-center justify-between rounded-md border border-black/15 px-3 py-2 text-sm font-medium md:hidden dark:border-white/20" onClick={() => setMobileNavOpen((open) => !open)} aria-expanded={mobileNavOpen}>
          Settings menu <span aria-hidden="true">{mobileNavOpen ? '−' : '+'}</span>
        </button>
        <div className={`${mobileNavOpen ? 'mt-2 block' : 'hidden'} rounded-lg border border-black/10 p-2 dark:border-white/10 md:mt-0 md:block`}>
          <SettingsNavigation section={section} onNavigate={closeMobileNav} />
        </div>
      </aside>
      <section className="min-w-0 flex-1 space-y-4" aria-label={`${section} settings`}>
        {section === 'profile' && <><ProfileContent /><PreferencesPanel /></>}
        {section === 'guide' && <GuideContent />}
        {section === 'about' && <AboutContent />}
      </section>
    </div>
  </main>;
}
