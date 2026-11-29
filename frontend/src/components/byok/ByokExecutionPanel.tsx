import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { toMessage } from '@/services/apiClient';
import { fmtTokens } from '@/utils/format';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import { useCurrency } from '@/context/CurrencyContext';
import {
  getConnectedCredentials,
  getProviderModels,
  executePrompt,
} from '@/services/byokService';
import type {
  ProviderCredential,
  PromptExecutionResponse,
  ProviderName,
} from '@/types/byok';

interface ByokExecutionPanelProps {
  optimizedPrompt: string;
  estimatedCost?: number;
  estimatedCurrency?: string;
  potentialSaving?: number;
}

export function ByokExecutionPanel({
  optimizedPrompt,
  estimatedCost,
  estimatedCurrency = 'USD',
  potentialSaving,
}: ByokExecutionPanelProps) {
  const toast = useToast();
  const { format } = useCurrency();
  const { copied, copy } = useCopyToClipboard();

  const [connectedCreds, setConnectedCreds] = useState<ProviderCredential[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<ProviderName | ''>('');
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [loadingCreds, setLoadingCreds] = useState(true);
  const [loadingModels, setLoadingModels] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<PromptExecutionResponse | null>(null);
  const [execError, setExecError] = useState<string | null>(null);

  // Load connected provider credentials
  const loadCredentials = useCallback(async () => {
    try {
      setLoadingCreds(true);
      const creds = await getConnectedCredentials();
      const validCreds = creds.filter((c) => c.status === 'connected');
      setConnectedCreds(validCreds);
      if (validCreds.length > 0) {
        setSelectedProvider(validCreds[0].provider);
      }
    } catch {
      // User might be unauthenticated or backend unreachable
      setConnectedCreds([]);
    } finally {
      setLoadingCreds(false);
    }
  }, []);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials]);

  // Load models when selected provider changes
  useEffect(() => {
    if (!selectedProvider) {
      setModels([]);
      setSelectedModel('');
      return;
    }

    let isMounted = true;
    setLoadingModels(true);
    getProviderModels(selectedProvider)
      .then((mList) => {
        if (!isMounted) return;
        setModels(mList);
        setSelectedModel(mList[0] ?? '');
      })
      .catch((err) => {
        if (!isMounted) return;
        toast(toMessage(err, `Failed to load models for ${selectedProvider}.`));
        setModels([]);
        setSelectedModel('');
      })
      .finally(() => {
        if (isMounted) setLoadingModels(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedProvider, toast]);

  const handleExecute = async () => {
    if (!selectedProvider || !selectedModel || !optimizedPrompt.trim()) return;

    try {
      setExecuting(true);
      setExecError(null);
      setExecutionResult(null);

      const res = await executePrompt({
        provider: selectedProvider,
        model: selectedModel,
        optimized_prompt: optimizedPrompt,
      });

      setExecutionResult(res);
      toast('Prompt executed successfully with provider!');
    } catch (err) {
      const msg = toMessage(err, 'Provider execution failed. Please verify your API key and quota.');
      setExecError(msg);
      toast(msg);
    } finally {
      setExecuting(false);
    }
  };

  if (loadingCreds) {
    return (
      <Card title="Execute with Your Provider (BYOK)">
        <p className="py-2 text-xs text-slate-500">Checking connected providers...</p>
      </Card>
    );
  }

  if (connectedCreds.length === 0) {
    return (
      <Card title="Execute with Your Provider (BYOK)">
        <div className="space-y-2 text-sm">
          <p className="text-slate-600 dark:text-slate-400">
            No LLM provider keys connected. Connect your OpenAI, Anthropic, or Gemini API keys in BYOK Provider to execute
            prompts and verify real-time token costs.
          </p>
          <Link
            href="/providers"
            className="inline-block text-xs font-semibold text-teal-700 underline dark:text-teal-400"
          >
            Manage provider connections
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Execute with Your Provider (BYOK)">
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Run your optimized prompt directly on your connected provider to inspect actual output, actual token usage, and
          Cost Engine calculated actual cost.
        </p>

        {/* Controls */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Provider"
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value as ProviderName)}
            disabled={executing}
          >
            {connectedCreds.map((c) => (
              <option key={c.provider} value={c.provider}>
                {c.provider.toUpperCase()} ({c.masked_key})
              </option>
            ))}
          </Select>

          <Select
            label="Model"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={executing || loadingModels || models.length === 0}
          >
            {loadingModels ? (
              <option value="">Loading models...</option>
            ) : models.length > 0 ? (
              models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))
            ) : (
              <option value="">No models available</option>
            )}
          </Select>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            loading={executing}
            disabled={executing || !selectedProvider || !selectedModel}
            onClick={handleExecute}
          >
            {executing ? 'Executing on Provider...' : `Run on ${selectedProvider.toUpperCase()}`}
          </Button>

          <span className="text-xs text-slate-500">
            Calls official provider API directly from backend.
          </span>
        </div>

        {execError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            <strong>Execution Error:</strong> {execError}
          </div>
        )}

        {/* Execution Results */}
        {executionResult && (
          <div className="mt-4 space-y-4 rounded-lg border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-2 dark:border-teal-900">
              <div className="flex items-center gap-2">
                <Badge tone="good">Execution Complete</Badge>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {executionResult.provider.toUpperCase()} &bull; {executionResult.model}
                </span>
              </div>
              <span className="text-xs text-slate-500">Duration: {executionResult.duration_ms}ms</span>
            </div>

            {/* Generated Response */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Provider Response:</span>
                <Button variant="ghost" className="text-xs py-1 px-2" onClick={() => copy(executionResult.response)}>
                  {copied ? 'Copied' : 'Copy Output'}
                </Button>
              </div>
              <div className="max-h-60 overflow-y-auto rounded-md bg-white p-3 font-mono text-xs text-slate-900 shadow-inner dark:bg-slate-900 dark:text-slate-100">
                <pre className="whitespace-pre-wrap">{executionResult.response}</pre>
              </div>
            </div>

            {/* Actual Token Metrics */}
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Actual Token Usage (Returned by Provider)
              </span>
              <div className="mt-1 grid grid-cols-3 gap-2">
                <div className="rounded border border-slate-200 bg-white p-2 text-center dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500">Input Tokens</div>
                  <div className="font-semibold text-sm">{fmtTokens(executionResult.usage.input_tokens ?? 0)}</div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2 text-center dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500">Output Tokens</div>
                  <div className="font-semibold text-sm">{fmtTokens(executionResult.usage.output_tokens ?? 0)}</div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2 text-center dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500">Total Tokens</div>
                  <div className="font-semibold text-sm">{fmtTokens(executionResult.usage.total_tokens ?? 0)}</div>
                </div>
              </div>
            </div>

            {/* Actual Cost & Distinct Comparison */}
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Cost Engine Billing: Estimated vs Actual
              </span>
              <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Estimated Cost (Prediction)</span>
                    <Badge tone="neutral">Estimate</Badge>
                  </div>
                  <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                    {format(estimatedCost, estimatedCurrency)}
                  </div>
                  {potentialSaving != null && (
                    <div className="mt-1 text-xs text-teal-600 dark:text-teal-400">
                      Estimated Saving: {format(potentialSaving, estimatedCurrency)}
                    </div>
                  )}
                </div>

                <div className="rounded border border-teal-300 bg-white p-3 dark:border-teal-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Actual Cost (From Provider Usage)</span>
                    {executionResult.cost.status === 'available' ? (
                      <Badge tone="good">Actual Verified</Badge>
                    ) : (
                      <Badge tone="warn">Unavailable</Badge>
                    )}
                  </div>
                  <div className="mt-1 text-base font-bold text-teal-800 dark:text-teal-300">
                    {executionResult.cost.status === 'available'
                      ? format(executionResult.cost.amount, executionResult.cost.currency ?? 'USD')
                      : 'Pricing Unavailable'}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {executionResult.cost.reason ?? 'Calculated using official provider rates via Cost Engine.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
