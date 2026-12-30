export type ReportTierId = 'sticker' | 'pvc' | 'a4' | 'advanced';

// Weight slabs (carats): each entry is [maxCaratInclusive, priceLkr]. Last slab applies to everything above.
const SLABS: Record<Exclude<ReportTierId, 'advanced'>, Array<[number, number]>> = {
  sticker: [
    [5, 300],
    [10, 500],
    [20, 800],
    [50, 1500],
    [Infinity, 2000]
  ],
  pvc: [
    [5, 1200],
    [10, 1500],
    [20, 2500],
    [50, 5000],
    // Above 50 ct has no published rate yet: highest published slab applies until a rate is set.
    [Infinity, 5000]
  ],
  a4: [
    [5, 4500],
    [10, 8000],
    [20, 15000],
    [50, 25000],
    [Infinity, 25000]
  ]
};

const ADVANCED_FLAT_FEE = 30000;

/** Weight-based pricing and the 1001+ serial series apply to work received from this date (Sri Lanka time). */
export const NEW_PRICING_START = '2026-11-21';
const NEW_PRICING_START_UTC = Date.parse('2026-11-20T18:30:00Z');

/** Flat per-report fees used for everything received before the start date (kept unchanged). */
const LEGACY_FLAT_FEES: Record<ReportTierId, number> = { sticker: 300, pvc: 1200, a4: 4500, advanced: 30000 };

/** True when a job/invoice pre-dates the new pricing and must keep the old flat fee. */
export function isLegacyPricingDate(dateLike?: string | null): boolean {
  if (!dateLike) return false;
  const t = Date.parse(dateLike);
  if (Number.isNaN(t)) return false;
  // Plain YYYY-MM-DD dates compare by calendar day; timestamps compare in absolute time.
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateLike.trim())) return dateLike.trim() < NEW_PRICING_START;
  return t < NEW_PRICING_START_UTC;
}

/** Extracts a numeric carat value from text such as "2.58 Carats", "623.230", "1.495 ct". */
export function parseCarats(text?: string | null): number | null {
  const m = String(text ?? '').match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return /\b(?:g|grams?)\b/i.test(text || '') ? Math.round(n * 500000) / 100000 : n;
}

export function getReportFee(tierId: string, weightText?: string | null, legacy = false): number {
  if (legacy) return LEGACY_FLAT_FEES[tierId as ReportTierId] ?? LEGACY_FLAT_FEES.pvc;
  if (tierId === 'advanced') return ADVANCED_FLAT_FEE;
  const slabs = SLABS[(tierId as 'sticker' | 'pvc' | 'a4')] || SLABS.pvc;
  const carats = parseCarats(weightText);
  if (carats === null) return slabs[0][1];
  for (const [max, price] of slabs) {
    if (carats <= max) return price;
  }
  return slabs[slabs.length - 1][1];
}

export function getReportWeightBand(tierId: string, weightText?: string | null): string {
  if (tierId === 'advanced') return 'Flat rate';
  const carats = parseCarats(weightText);
  if (carats === null) return 'Up to 5 ct';
  if (carats <= 5) return 'Up to 5 ct';
  if (carats <= 10) return '5 â€“ 10 ct';
  if (carats <= 20) return '10 â€“ 20 ct';
  if (carats <= 50) return '20 â€“ 50 ct';
  return 'Above 50 ct';
}

