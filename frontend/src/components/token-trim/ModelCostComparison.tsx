import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { fmtPercent } from '@/utils/format';
import { useAsync } from '@/hooks/useAsync';
import { send } from '@/services/data';
import { useCurrency } from '@/context/CurrencyContext';

type SortBy = 'optimizedCost' | 'savings' | 'model';

type ComparisonRow = {
  model: string;
  provider: string;
  input_price_per_1k: number | null;
  output_price_per_1k: number | null;
  currency: string | null;
  original_cost: number | null;
  optimized_cost: number | null;
  savings: number | null;
  savings_percent: number | null;
  available: boolean;
  unavailable_reason: string | null;
};

type ComparisonResponse = { rows: ComparisonRow[]; lowest_cost_model: string | null };

export function ModelCostComparison({ originalInputTokens, optimizedInputTokens, predictedOutputTokens }: {
  originalInputTokens: number;
  optimizedInputTokens: number;
  predictedOutputTokens: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [provider, setProvider] = useState('all');
  const [sortBy, setSortBy] = useState<SortBy>('optimizedCost');
  const { format } = useCurrency();
  const { state } = useAsync(async () => {
    if (!expanded) return { rows: [], lowest_cost_model: null };
    return send<ComparisonResponse>('post', '/models/compare-costs', {
      original_input_tokens: originalInputTokens,
      optimized_input_tokens: optimizedInputTokens,
      predicted_output_tokens: predictedOutputTokens,
    });
  }, [expanded, originalInputTokens, optimizedInputTokens, predictedOutputTokens],
  'Unable to retrieve model pricing. Please try again.');
  const data = state.status === 'success' ? state.data : null;

  const rows = useMemo(() => {
    const filtered = (data?.rows ?? []).filter((row) => provider === 'all' || row.provider === provider);
    return [...filtered].sort((a, b) => {
      if (sortBy === 'model') return a.model.localeCompare(b.model);
      if (sortBy === 'savings') return Number(b.savings ?? -Infinity) - Number(a.savings ?? -Infinity);
      return Number(a.optimized_cost ?? Infinity) - Number(b.optimized_cost ?? Infinity);
    });
  }, [data, provider, sortBy]);

  const availableRows = rows.filter((row) => row.available && row.optimized_cost !== null && row.savings !== null);
  const lowestCost = availableRows.length ? Math.min(...availableRows.map((row) => row.optimized_cost!)) : null;
  const highestSavings = availableRows.length ? Math.max(...availableRows.map((row) => row.savings!)) : null;
  const lowestRow = availableRows.find((row) => row.optimized_cost === lowestCost);
  const highestSavingsRow = availableRows.find((row) => row.savings === highestSavings);

  return (
    <Card title="Compare Across LLMs">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        Compare the estimated cost of your original and optimized prompt across different AI models.
      </p>
      <Button
        aria-expanded={expanded}
        aria-controls="model-cost-comparison-details"
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded ? 'Hide comparison' : 'Compare All Supported LLMs'}
      </Button>
      {expanded && (
        <div id="model-cost-comparison-details" className="mt-4 space-y-3">
          {state.status === 'loading' && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">Loading verified model pricing…</p>}
          {state.status === 'error' && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.message}</p>}
          {data && <p role="note" className="rounded-md border border-teal-500/30 bg-teal-100/70 px-3 py-2 text-sm text-teal-950 dark:bg-teal-950/40 dark:text-teal-100">
            Costs use the Cost Engine’s current verified pricing and the same input and predicted output token counts for every model.
          </p>}

          {data && <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Summary label="Lowest optimized cost" value={lowestCost === null ? 'Pricing unavailable' : format(lowestCost, lowestRow?.currency ?? 'USD')} detail={lowestRow?.model} />
            <Summary label="Highest potential savings" value={highestSavings === null ? 'Pricing unavailable' : format(highestSavings, highestSavingsRow?.currency ?? 'USD')} detail={highestSavingsRow?.model} />
            <Summary label="Models compared" value={String(availableRows.length)} detail={`${rows.length - availableRows.length} pricing unavailable`} />
          </div>
          }

          {data && <div className="flex flex-wrap items-end gap-2 rounded-md border border-black/10 bg-surface/20 p-2 dark:border-white/10">
            <label className="block text-xs font-medium">
              Provider
              <select
                aria-label="Filter by provider"
                value={provider}
                onChange={(event) => setProvider(event.target.value)}
                className="mt-1 block min-w-36 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-950"
              >
                <option value="all">All providers</option>
                {Array.from(new Set(data.rows.map((row) => row.provider)).values()).map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium">
              Sort by
              <select
                aria-label="Sort comparisons"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortBy)}
                className="mt-1 block min-w-52 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-950"
              >
                <option value="optimizedCost">Optimized cost (lowest first)</option>
                <option value="savings">Potential savings (highest first)</option>
                <option value="model">Model name (A–Z)</option>
              </select>
            </label>
          </div>}

          {data && <div className="-mx-1 overflow-x-auto rounded-md border border-black/10 dark:border-white/10">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-surface/40 text-xs uppercase tracking-wide text-slate-600 dark:text-slate-300">
                <tr>
                  <th scope="col" className="px-3 py-2.5">Model</th>
                  <th scope="col" className="px-3 py-2.5">Provider</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Original</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Optimized</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Potential savings</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Savings %</th>
                  <th scope="col" className="px-3 py-2.5">Pricing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10 dark:divide-white/10">
                {rows.map((row) => {
                  const isLowest = row.available && row.model === lowestRow?.model && row.provider === lowestRow?.provider;
                  const isHighestSavings = row.available && row.model === highestSavingsRow?.model && row.provider === highestSavingsRow?.provider;
                  return (
                    <tr key={`${row.provider}:${row.model}`} className={isLowest ? 'bg-teal-100/70 dark:bg-teal-950/50' : ''}>
                      <td className="px-3 py-2.5 break-words font-medium">
                        <div className="flex flex-wrap items-center gap-1.5"><span>{row.model}</span>{isLowest && <Badge tone="good">Lowest cost</Badge>}</div>
                      </td>
                      <td className="px-3 py-2.5 font-medium capitalize">{row.provider}</td>
                      {row.available ? <>
                        <td className="px-3 py-2.5 text-right tabular-nums">{format(row.original_cost, row.currency ?? 'USD')}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{format(row.optimized_cost, row.currency ?? 'USD')}</td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums text-teal-800 dark:text-teal-300"><div className="flex items-center justify-end gap-1.5">{format(row.savings, row.currency ?? 'USD')}{isHighestSavings && <Badge tone="good">Highest</Badge>}</div></td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmtPercent(row.savings_percent)}</td>
                        <td className="px-3 py-2.5"><Badge tone="good">Verified</Badge></td>
                      </> : <>
                        <td className="px-3 py-2.5 text-right tabular-nums">—</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">—</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">—</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">—</td>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300"><Badge tone="warn">{row.unavailable_reason ?? 'Pricing unavailable'}</Badge></td>
                      </>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>}
          {data && <p className="text-xs text-slate-600 dark:text-slate-400">Only current official pricing is compared. Models without verified pricing are excluded from the lowest-cost result.</p>}
        </div>
      )}
    </Card>
  );
}

function Summary({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0 rounded-md border border-black/10 bg-surface/20 p-3 dark:border-white/10">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</p>
      <p className="mt-1 break-words text-lg font-semibold tabular-nums">{value}</p>
      {detail && <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">{detail}</p>}
    </div>
  );
}
