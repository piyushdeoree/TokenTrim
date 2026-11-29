import type { ExecutionAdapter, PromptExecutionRequest, PromptExecutionResult } from '@/types/execution';
import type { ConnectProviderRequest, ProviderConnection, ProviderId, ProviderModel } from '@/types/provider';
import { load, send } from '@/services/data';
import { toMessage } from '@/services/apiClient';

interface BackendCredentialOut {
  provider: ProviderId;
  masked_key: string;
  status: 'connected' | 'invalid';
  created_at: string;
  updated_at: string;
  last_validated_at?: string | null;
}

interface BackendModelsOut {
  provider: ProviderId;
  models: string[];
}

interface BackendExecutionOut {
  execution_id: string;
  provider: ProviderId;
  model: string;
  response: string;
  usage: {
    input_tokens?: number | null;
    output_tokens?: number | null;
    total_tokens?: number | null;
  };
  cost: {
    amount?: number | null;
    currency?: string | null;
    status: 'available' | 'unavailable';
    reason?: string | null;
  };
  duration_ms: number;
  status: 'completed';
}

export function createBackendAdapter(): ExecutionAdapter {
  return {
    async listProviders(): Promise<ProviderConnection[]> {
      try {
        const creds = await load<BackendCredentialOut[]>('/provider-credentials');
        if (!Array.isArray(creds)) return [];
        return creds.map((c) => ({
          provider: c.provider,
          status: c.status === 'connected' ? 'connected' : 'disconnected',
          connectedAt: c.created_at,
          maskedKey: c.masked_key,
        }));
      } catch {
        return [];
      }
    },

    async connectProvider(request: ConnectProviderRequest): Promise<ProviderConnection> {
      try {
        const res = await send<BackendCredentialOut>('post', `/provider-credentials/${request.provider}`, {
          api_key: request.apiKey,
        });
        return {
          provider: res.provider,
          status: res.status === 'connected' ? 'connected' : 'disconnected',
          connectedAt: res.created_at,
          maskedKey: res.masked_key,
        };
      } catch (err: unknown) {
        const errObj = err as { response?: { status?: number } };
        if (errObj?.response?.status === 409) {
          const res = await send<BackendCredentialOut>('put', `/provider-credentials/${request.provider}`, {
            api_key: request.apiKey,
          });
          return {
            provider: res.provider,
            status: res.status === 'connected' ? 'connected' : 'disconnected',
            connectedAt: res.created_at,
            maskedKey: res.masked_key,
          };
        }
        throw new Error(toMessage(err));
      }
    },

    async disconnectProvider(provider: ProviderId): Promise<void> {
      try {
        await send('delete', `/provider-credentials/${provider}`);
      } catch (err) {
        throw new Error(toMessage(err));
      }
    },

    async testProvider(provider: ProviderId): Promise<{ success: boolean; message: string }> {
      try {
        const res = await send<BackendCredentialOut>('post', `/provider-credentials/${provider}/test`);
        return {
          success: res.status === 'connected',
          message: res.status === 'connected'
            ? `Connection to ${provider} verified successfully.`
            : `Provider key status: ${res.status}`,
        };
      } catch (err) {
        return {
          success: false,
          message: toMessage(err),
        };
      }
    },

    async listModels(provider: ProviderId): Promise<ProviderModel[]> {
      try {
        const res = await load<BackendModelsOut>(`/provider-credentials/${provider}/models`);
        const modelList = res && Array.isArray(res.models) ? res.models : [];
        return modelList.map((modelId) => ({
          id: modelId,
          name: modelId,
          provider,
          availability: 'live',
        }));
      } catch (err) {
        throw new Error(toMessage(err));
      }
    },

    async executePrompt(request: PromptExecutionRequest): Promise<PromptExecutionResult> {
      try {
        const res = await send<BackendExecutionOut>('post', '/executions', {
          provider: request.provider,
          model: request.model,
          optimized_prompt: request.prompt,
          max_output_tokens: 1024,
        });

        return {
          id: res.execution_id,
          provider: res.provider,
          model: res.model,
          response: res.response,
          usage: {
            inputTokens: res.usage?.input_tokens ?? null,
            outputTokens: res.usage?.output_tokens ?? null,
            totalTokens: res.usage?.total_tokens ?? null,
          },
          actualCost: {
            amount: res.cost?.status === 'available' ? res.cost.amount : null,
            currency: res.cost?.currency ?? 'USD',
          },
          actualSavings: null,
          durationMs: res.duration_ms ?? null,
          isDemo: false,
          createdAt: new Date().toISOString(),
        };
      } catch (err) {
        throw new Error(toMessage(err));
      }
    },
  };
}
