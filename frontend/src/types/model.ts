export type PricingStatus = 'official_verified' | 'manual_unverified' | 'estimated' | 'stale';

export interface ModelPricing {
  model: string;
  provider: string;
  input: number;
  output: number;
  context: number | null;
  currency?: string;
  pricingStatus?: PricingStatus;
  pricingVersion?: number;
  sourceUrl?: string | null;
  lastVerified?: string | null;
}
