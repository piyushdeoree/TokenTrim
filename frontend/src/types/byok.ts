export type ProviderName = 'openai' | 'gemini' | 'anthropic';

export interface SupportedProvider {
  provider: ProviderName;
  display_name: string;
}

export interface ProviderCredential {
  provider: ProviderName;
  masked_key: string;
  status: 'connected' | 'invalid';
  created_at: string;
  updated_at: string;
  last_validated_at?: string | null;
}

export interface ProviderModelsResponse {
  provider: ProviderName;
  models: string[];
}

export interface PromptExecutionRequest {
  provider: ProviderName;
  model: string;
  optimized_prompt: string;
  max_output_tokens?: number;
  temperature?: number | null;
}

export interface ExecutionUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  total_tokens?: number | null;
}

export interface ExecutionCost {
  amount?: number | null;
  currency?: string | null;
  status: 'available' | 'unavailable';
  reason?: string | null;
}

export interface PromptExecutionResponse {
  execution_id: string;
  provider: ProviderName;
  model: string;
  response: string;
  usage: ExecutionUsage;
  cost: ExecutionCost;
  duration_ms: number;
  status: 'completed';
}
