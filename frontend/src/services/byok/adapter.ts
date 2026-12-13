import type { ExecutionAdapter } from '@/types/execution';
import { createDemoAdapter } from './demoAdapter';
import { createBackendAdapter } from './backendAdapter';

export const IS_BYOK_DEMO_MODE = process.env.NEXT_PUBLIC_BYOK_MODE === 'demo';
let adapter: ExecutionAdapter | undefined;

/** Install an adapter (for tests or explicit overrides). */
export function configureByokAdapter(next: ExecutionAdapter | null) {
  adapter = next ?? undefined;
}

export function isByokAvailable() {
  return true;
}

export function getByokAdapter(): ExecutionAdapter {
  if (adapter) return adapter;
  if (IS_BYOK_DEMO_MODE) {
    adapter = createDemoAdapter();
    return adapter;
  }
  adapter = createBackendAdapter();
  return adapter;
}
