import { useAsync } from './useAsync';
import { load } from '@/services/data';
import type { PricingStatus } from '@/types/model';
import { isCurrencyCode } from '@/utils/format';

export const useModelPricing = (enabled = true) =>
  useAsync(async () => {
    if (!enabled) return [];
    type Pricing = {
      model: string;
      provider: string;
      input_price_per_1k: number;
      output_price_per_1k: number;
      currency?: string;
      pricing_status?: PricingStatus;
      pricing_version?: number;
      source_url?: string | null;
      last_verified?: string | null;
      context_window?: number | null;
    };
    type Model = { name: string; context_window: number | null };
    const [pricing, models] = await Promise.all([load<Pricing[]>('/models/pricing'), load<Model[]>('/models')]);
    if (!Array.isArray(pricing) || !Array.isArray(models)) throw new Error('Model pricing API returned an invalid response.');
    const context = new Map(models.filter((m) => typeof m?.name === 'string').map((m) => [m.name, m.context_window]));
    return pricing.map((p) => {
      if (!p || typeof p.model !== 'string' || typeof p.provider !== 'string'
          || !Number.isFinite(p.input_price_per_1k) || !Number.isFinite(p.output_price_per_1k)) {
        throw new Error('Model pricing API returned an invalid pricing record.');
      }
      if (p.currency === undefined || p.currency === null || !isCurrencyCode(p.currency)) {
        const currency = p.currency == null ? '(missing)' : String(p.currency);
        throw new Error(`Model pricing API returned invalid currency code for ${p.model}: ${currency}`);
      }
      return {
        model: p.model,
        provider: p.provider,
        input: p.input_price_per_1k * 1000,
        output: p.output_price_per_1k * 1000,
        context: p.context_window ?? context.get(p.model) ?? null,
        currency: p.currency,
        pricingStatus: p.pricing_status,
        pricingVersion: p.pricing_version,
        sourceUrl: p.source_url ?? null,
        lastVerified: p.last_verified ?? null,
      };
    });
  }, [enabled]);
