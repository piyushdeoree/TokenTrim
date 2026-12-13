import { useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { toMessage } from '@/services/apiClient';
import {
  getSupportedProviders,
  getConnectedCredentials,
  connectProvider,
  testProviderConnection,
  disconnectProvider,
} from '@/services/byokService';
import type { SupportedProvider, ProviderCredential, ProviderName } from '@/types/byok';

export function ProviderCredentialsManager() {
  const toast = useToast();
  const [providers, setProviders] = useState<SupportedProvider[]>([]);
  const [credentials, setCredentials] = useState<Record<string, ProviderCredential>>({});
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState<string | null>(null);

  // Modal state
  const [activeProvider, setActiveProvider] = useState<ProviderName | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [supported, creds] = await Promise.all([
        getSupportedProviders().catch(() => [
          { provider: 'openai' as ProviderName, display_name: 'OpenAI' },
          { provider: 'gemini' as ProviderName, display_name: 'Google Gemini' },
          { provider: 'anthropic' as ProviderName, display_name: 'Anthropic Claude' },
        ]),
        getConnectedCredentials().catch(() => []),
      ]);

      setProviders(supported);
      const credMap: Record<string, ProviderCredential> = {};
      creds.forEach((c) => {
        credMap[c.provider] = c;
      });
      setCredentials(credMap);
    } catch (err) {
      toast(toMessage(err, 'Failed to load provider credentials.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenConnect = (provider: ProviderName) => {
    setActiveProvider(provider);
    setApiKeyInput('');
    setFormError(null);
  };

  const handleCloseModal = () => {
    setActiveProvider(null);
    setApiKeyInput('');
    setFormError(null);
    setSubmitting(false);
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProvider || !apiKeyInput.trim()) return;

    try {
      setSubmitting(true);
      setFormError(null);
      await connectProvider(activeProvider, apiKeyInput.trim());
      toast(`Connected ${activeProvider} successfully.`);
      handleCloseModal();
      await loadData();
    } catch (err) {
      setFormError(toMessage(err, 'Failed to connect provider. Please check your API key.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTest = async (provider: ProviderName) => {
    try {
      setTesting(provider);
      const updated = await testProviderConnection(provider);
      setCredentials((prev) => ({ ...prev, [provider]: updated }));
      toast(`Connection to ${provider} verified successfully.`);
    } catch (err) {
      toast(toMessage(err, `Failed to connect to ${provider}. Please re-check the key.`));
      await loadData();
    } finally {
      setTesting(null);
    }
  };

  const handleDisconnect = async (provider: ProviderName) => {
    if (!window.confirm(`Disconnect ${provider}? Your stored API key will be permanently deleted.`)) {
      return;
    }
    try {
      await disconnectProvider(provider);
      toast(`Disconnected ${provider}.`);
      await loadData();
    } catch (err) {
      toast(toMessage(err, `Failed to disconnect ${provider}.`));
    }
  };

  return (
    <Card title="BYOK: Model Provider API Keys">
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Bring Your Own Key (BYOK) allows TokenTrim to execute optimized prompts directly through your own LLM accounts.
          Keys are encrypted at rest with Fernet AES and never exposed in browser storage.
        </p>

        {loading ? (
          <div className="py-4 text-center text-sm text-slate-500">Loading providers...</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {providers.map((p) => {
              const cred = credentials[p.provider];
              const isConnected = !!cred && cred.status === 'connected';
              const isTestingThis = testing === p.provider;

              return (
                <div key={p.provider} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{p.display_name}</span>
                      {isConnected ? (
                        <Badge tone="good">Connected</Badge>
                      ) : cred?.status === 'invalid' ? (
                        <Badge tone="bad">Invalid Key</Badge>
                      ) : (
                        <Badge tone="neutral">Not configured</Badge>
                      )}
                    </div>
                    {cred ? (
                      <p className="text-xs text-slate-500">
                        Key: <code className="bg-slate-100 px-1 py-0.5 rounded dark:bg-slate-800">{cred.masked_key}</code>
                        {cred.last_validated_at && (
                          <span className="ml-2">
                            • Verified: {new Date(cred.last_validated_at).toLocaleDateString()}
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400">No API key registered for this provider.</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isConnected ? (
                      <>
                        <Button
                          variant="ghost"
                          loading={isTestingThis}
                          onClick={() => handleTest(p.provider)}
                        >
                          Test Connection
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => handleOpenConnect(p.provider)}
                        >
                          Update Key
                        </Button>
                        <Button
                          variant="ghost"
                          className="text-red-600 border-red-300 dark:border-red-800 dark:text-red-400"
                          onClick={() => handleDisconnect(p.provider)}
                        >
                          Disconnect
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={() => handleOpenConnect(p.provider)}
                      >
                        Connect Key
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {activeProvider && (
        <Modal
          title={`Connect ${providers.find((p) => p.provider === activeProvider)?.display_name ?? activeProvider} API Key`}
          onClose={handleCloseModal}
        >
          <form onSubmit={handleSaveKey} className="space-y-4">
            <p className="text-xs text-slate-500">
              Enter your official provider API key. It will be verified against the provider before saving.
            </p>

            <Input
              label="API Key"
              type="password"
              placeholder={activeProvider === 'openai' ? 'sk-...' : activeProvider === 'anthropic' ? 'sk-ant-...' : 'AIzaSy...'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              required
              autoFocus
            />

            {formError && (
              <div className="rounded-md bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={handleCloseModal} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={submitting} disabled={submitting || !apiKeyInput.trim()}>
                Connect Key
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}
