import { load, send } from './data';
import type {
  SupportedProvider,
  ProviderCredential,
  ProviderModelsResponse,
  PromptExecutionRequest,
  PromptExecutionResponse,
  ProviderName,
} from '@/types/byok';

export async function getSupportedProviders(): Promise<SupportedProvider[]> {
  return load<SupportedProvider[]>('/providers');
}

export async function getConnectedCredentials(): Promise<ProviderCredential[]> {
  return load<ProviderCredential[]>('/provider-credentials');
}

export async function connectProvider(provider: ProviderName, apiKey: string): Promise<ProviderCredential> {
  return send<ProviderCredential>('post', `/provider-credentials/${provider}`, { api_key: apiKey });
}

export async function testProviderConnection(provider: ProviderName): Promise<ProviderCredential> {
  return send<ProviderCredential>('post', `/provider-credentials/${provider}/test`);
}

export async function getProviderModels(provider: ProviderName): Promise<string[]> {
  const res = await load<ProviderModelsResponse>(`/provider-credentials/${provider}/models`);
  return res.models;
}

export async function disconnectProvider(provider: ProviderName): Promise<void> {
  await send<void>('delete', `/provider-credentials/${provider}`);
}

export async function executePrompt(req: PromptExecutionRequest): Promise<PromptExecutionResponse> {
  return send<PromptExecutionResponse>('post', '/executions', req);
}
