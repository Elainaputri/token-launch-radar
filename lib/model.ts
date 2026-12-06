// The token radar's valuation engine.
//
// Every figure here comes from the sealed snapshot: no protocol name is special-cased and no
// number is hand-picked. A pre-token protocol's implied value is its TVL times a comparable
// multiple drawn from token-bearing protocols of the same category, then adjusted for size,
// seven-day growth, how long it has run with no token, and how many chains it spans.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

/** The snapshot out of a file's text, refused unless it carries the fields the radar reads. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || p.slug.length === 0) throw new SnapshotError(`snapshot.json's protocol ${i} has no slug`);
    if (typeof p.name !== 'string') throw new SnapshotError(`snapshot.json's protocol ${i} has no name`);
    if (typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} has no TVL`);
    const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    const str = (x: unknown): string | null => (typeof x === 'string' && x.length > 0 ? x : null);
    return {
      slug: p.slug,
      name: p.name,
      category: str(p.category),
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: num(p.change_7d),
      mcap_usd: num(p.mcap_usd),
      listed_at: str(p.listed_at),
      gecko_id: str(p.gecko_id),
      symbol: str(p.symbol),
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** A protocol records no token: no market cap, no CoinGecko id and no ticker. Never "has none". */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** A protocol whose token trades: its market cap is a fact, so it is a comparable, never a rank. */
export function tokenTrades(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

// ------------------------------------------------------------------ small statistics

/** The median of numbers; null on an empty list. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const a = values.slice().sort((x, y) => x - y);
  const n = a.length;
  return n % 2 === 1 ? a[(n - 1) / 2]! : (a[n / 2 - 1]! + a[n / 2]!) / 2;
}

/** A quantile by linear interpolation, 0..1; null on an empty list. */
export function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const a = values.slice().sort((x, y) => x - y);
  if (a.length === 1) return a[0]!;
  const at = (a.length - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return a[lo]! + (a[hi]! - a[lo]!) * (at - lo);
}

/** Keep the values inside [Q1 - k*IQR, Q3 + k*IQR]: one wild comparable cannot set the multiple. */
export function trimOutliers(values: number[], k = 1.5): number[] {
  if (values.length < 4) return values.slice();
  const q1 = quantile(values, 0.25)!;
  const q3 = quantile(values, 0.75)!;
  const iqr = q3 - q1;
  if (!(iqr > 0)) {
    // Every middle value the same: fall back to the median absolute deviation, so one wild
    // comparable is still dropped when the quartiles cannot see it.
    const m = median(values)!;
    const mad = median(values.map((v) => Math.abs(v - m)))!;
    return mad > 0 ? values.filter((v) => Math.abs(v - m) <= 3 * mad) : values.filter((v) => v === m);
  }
  const lo = q1 - k * iqr;
  const hi = q3 + k * iqr;
  return values.filter((v) => v >= lo && v <= hi);
}

// ------------------------------------------------------------------ comparables

/** One token-bearing protocol: the market's own multiple, TVL to market cap. */
export interface Comparable {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

/** The category families: a category too thin to speak for itself borrows its relatives' peers. */
const FAMILY_OF: Record<string, string> = {
  // credit: lending markets and the stable value they mint
  Lending: 'credit', CDP: 'credit', 'CDP Manager': 'credit', 'Collateral Management': 'credit',
  'Collateral Markets': 'credit', 'Uncollateralized Lending': 'credit', 'Interest Rate Derivatives': 'credit',
  'Stablecoin Issuer': 'credit', 'Stablecoin Wrapper': 'credit', 'Dual-Token Stablecoin': 'credit', 'Algo-Stables': 'credit',
  // capital allocation: who puts money to work, and where
  'Risk Curators': 'capital-allocation', 'Onchain Capital Allocator': 'capital-allocation', Yield: 'capital-allocation',
  'Yield Aggregator': 'capital-allocation', 'Governance Incentives': 'capital-allocation', Launchpad: 'capital-allocation',
  Farm: 'capital-allocation', Indexes: 'capital-allocation', 'Options Vault': 'capital-allocation', 'Asset Management': 'capital-allocation',
  // trading: venues, perps and market structure
  Dexs: 'trading', Derivatives: 'trading', Options: 'trading', Synthetics: 'trading', 'Basis Trading': 'trading',
  'Prediction Market': 'trading', 'Leveraged Farming': 'trading', 'Liquidity Manager': 'trading',
  // real assets and payments
  RWA: 'real-assets', Payments: 'real-assets', 'Crypto Card Issuer': 'real-assets', 'Reserve Currency': 'real-assets', CeDeFi: 'real-assets',
  // staking and restaking
  'Liquid Staking': 'staking', 'Liquid Restaking': 'staking', Restaking: 'staking', 'Staking Pool': 'staking',
  'Restaked BTC': 'staking', 'Anchor BTC': 'staking', 'Decentralized BTC': 'staking',
  // rails: chains, bridges and exchanges
  Bridge: 'rails', 'Canonical Bridge': 'rails', 'Cross Chain Bridge': 'rails', CEX: 'rails', Chain: 'rails',
  // ai and services
  'AI Agents': 'ai', 'Decentralized AI': 'ai',
  Insurance: 'services', Privacy: 'services', 'NFT Marketplace': 'services', 'OTC Marketplace': 'services',
  'Token Locker': 'services', DOR: 'services',
};

/** Which pool a protocol's multiple came from: its category, its family, or the whole market. */
export type PoolLevel = 'category' | 'family' | 'global';

/** A comparable set as the model uses it, with the trimming it went through shown. */
export interface Pool {
  level: PoolLevel;
  label: string;
  raw_n: number;
  n: number;
  median: number;
  p25: number;
  p75: number;
  iqr: number;
}

/** The sample a category's multiple is shrunk from: small ones lean on the global median. */
const SHRINK_K = 4;

/** Every token-bearing protocol with a usable market cap, and its multiple. */
export function comparables(snapshot: Snapshot): Comparable[] {
  return snapshot.protocols
    .filter(tokenTrades)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      ratio: p.mcap_usd! / p.tvl_usd,
    }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** A pool of ratios: the level it came from, its count, and its median and middle half. */
function poolOf(level: PoolLevel, label: string, all: Comparable[], global: { p25: number; p75: number }): Pool {
  const raw = all.map((c) => c.ratio).filter((r) => Number.isFinite(r) && r > 0);
  const kept = trimOutliers(raw);
  const m = median(kept) ?? global.p25;
  const enough = kept.length >= 4;
  return {
    level,
    label,
    raw_n: raw.length,
    n: kept.length,
    median: m,
    p25: enough ? quantile(kept, 0.25)! : global.p25,
    p75: enough ? quantile(kept, 0.75)! : global.p75,
    iqr: enough ? quantile(kept, 0.75)! - quantile(kept, 0.25)! : global.p75 - global.p25,
  };
}

/** The pool a protocol's multiple is drawn from: category, then family, then the whole market. */
export function poolFor(p: SnapshotProtocol, comps: Comparable[], global: Pool): Pool {
  if (p.category !== null) {
    const same = comps.filter((c) => c.category === p.category);
    if (trimOutliers(same.map((c) => c.ratio)).length >= 4) return poolOf('category', p.category, same, global);
    const family = FAMILY_OF[p.category];
    if (family !== undefined) {
      const kin = comps.filter((c) => c.category !== null && FAMILY_OF[c.category] === family);
      if (trimOutliers(kin.map((c) => c.ratio)).length >= 4) return poolOf('family', `${p.category} family (${family})`, kin, global);
    }
  }
  return poolOf('global', 'whole market', comps, global);
}

/** The pool of every token-bearing protocol: the fallback, and the median others shrink to. */
export function globalPool(comps: Comparable[]): Pool {
  const raw = comps.map((c) => c.ratio).filter((r) => Number.isFinite(r) && r > 0);
  const kept = trimOutliers(raw);
  const m = median(kept) ?? 0;
  const p25 = quantile(kept, 0.25) ?? m;
  const p75 = quantile(kept, 0.75) ?? m;
  return { level: 'global', label: 'whole market', raw_n: raw.length, n: kept.length, median: m, p25, p75, iqr: p75 - p25 };
}

/** The multiple actually applied: the pool's median, shrunk toward the global median by sample size. */
export function shrunkMedian(pool: Pool, global: Pool): number {
  return (pool.n * pool.median + SHRINK_K * global.median) / (pool.n + SHRINK_K);
}

// ------------------------------------------------------------------ the valuation

const DAY_MS = 86_400_000;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Whole days from a listing day to the snapshot day, never negative; null when either is absent. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** One multiplier of the valuation, with the reason it has that value. */
export interface Adjustment {
  key: 'size' | 'growth' | 'age' | 'chains';
  label: string;
  mult: number;
  detail: string;
}

/** A token-bearing protocol shown beside a pre-token one as its comparable. */
export interface Peer {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  /** Where the peer came from: the same category, its family, or the whole market. */
  source: 'category' | 'family' | 'market';
}

/** One line of the confidence score: what moved it and by how much. */
export interface ConfidencePart {
  label: string;
  delta: number;
}

/** One line of the step-by-step working the detail view shows. */
export interface ValuationStep {
  n: number;
  label: string;
  value: string;
  detail: string;
}

/** Everything the model says about one protocol. */
export interface Valuation {
  implied: number;
  low: number;
  high: number;
  confidence: number;
  ratio: number;
  pool: Pool;
  age_days: number | null;
  growth_pct: number | null;
  adjustments: Adjustment[];
  peers: Peer[];
  steps: ValuationStep[];
  confidence_parts: ConfidencePart[];
}

/** The model's constants, stated on the page and in the source. */
export const MODEL = {
  version: 'radar-2',
  size_elasticity: -0.12,
  size_floor: 0.7,
  size_ceiling: 1.6,
  growth_weight: 0.25,
  growth_damping: 30,
  growth_floor: -80,
  growth_ceiling: 80,
  age_floor: 0.85,
  age_range: 0.3,
  age_full_days: 1460,
  chain_weight: 0.04,
  chain_ceiling: 1.15,
};

/** A comparable set of peers for a protocol: same category first, then family, then the market. */
function peersFor(p: SnapshotProtocol, comps: Comparable[]): Peer[] {
  const closeness = (a: Comparable, b: Comparable): number =>
    Math.abs(Math.log(a.tvl_usd / p.tvl_usd)) - Math.abs(Math.log(b.tvl_usd / p.tvl_usd)) || b.tvl_usd - a.tvl_usd;
  const chosen: { c: Comparable; source: Peer['source'] }[] = [];
  const take = (list: Comparable[], upTo: number, source: Peer['source']): void => {
    for (const c of list.slice().sort(closeness)) {
      if (chosen.length >= upTo) break;
      if (!chosen.some((x) => x.c.slug === c.slug)) chosen.push({ c, source });
    }
  };
  if (p.category !== null) take(comps.filter((c) => c.category === p.category), 3, 'category');
  const family = p.category === null ? undefined : FAMILY_OF[p.category];
  if (family !== undefined) take(comps.filter((c) => c.category !== null && FAMILY_OF[c.category] === family), 5, 'family');
  take(comps, 5, 'market');
  return chosen.slice(0, 5).map(({ c, source }) => ({ slug: c.slug, name: c.name, symbol: c.symbol, category: c.category, tvl_usd: c.tvl_usd, mcap_usd: c.mcap_usd, ratio: c.ratio, source }));
}

/**
 * The confidence score, as the components that made it: starts at 92 and falls with the pool's
 * fallback level, a thin sample, a wide spread, a volatile or missing seven-day change, a young
 * or missing listing, a single chain, a small TVL and a missing category. 20 to 96.
 */
export function confidenceParts(p: SnapshotProtocol, pool: Pool, age: number | null): { score: number; parts: ConfidencePart[] } {
  const parts: ConfidencePart[] = [];
  let c = 92;
  const add = (label: string, delta: number): void => {
    if (delta === 0) return;
    c += delta;
    parts.push({ label, delta });
  };
  add(pool.level === 'family' ? 'category family pool' : pool.level === 'global' ? 'whole-market pool' : '', pool.level === 'family' ? -12 : pool.level === 'global' ? -24 : 0);
  add(pool.n < 8 ? `thin sample: ${pool.n} peers` : '', pool.n >= 8 ? 0 : -Math.min(8, 8 - pool.n));
  const relIqr = pool.median > 0 ? pool.iqr / pool.median : 1;
  add(relIqr > 0.8 ? `wide peer spread: IQR/median ${relIqr.toFixed(2)}` : '', relIqr > 1.5 ? -12 : relIqr > 0.8 ? -6 : 0);
  const g = p.change_7d;
  add(g === null ? 'no seven-day record' : Math.abs(g) > 10 ? `volatile seven-day change: ${pct(g)}` : '', g === null ? -8 : Math.abs(g) > 50 ? -10 : Math.abs(g) > 25 ? -6 : Math.abs(g) > 10 ? -2 : 0);
  add(age === null ? 'no listed_at record' : age < 180 ? `young listing: ${age} days` : age < 365 ? `listing under a year: ${age} days` : '', age === null ? -8 : age < 180 ? -8 : age < 365 ? -4 : 0);
  add(p.chains.length === 1 ? 'a single chain' : '', p.chains.length === 1 ? -4 : 0);
  add(p.tvl_usd < 1e7 ? `small TVL: ${usd(p.tvl_usd)}` : p.tvl_usd < 25e6 ? `TVL under $25M: ${usd(p.tvl_usd)}` : '', p.tvl_usd < 1e7 ? -6 : p.tvl_usd < 25e6 ? -3 : 0);
  add(p.category === null ? 'no category' : '', p.category === null ? -10 : 0);
  add(p.chains.length === 0 ? 'no chains' : '', p.chains.length === 0 ? -5 : 0);
  return { score: clamp(Math.round(c), 20, 96), parts };
}

/**
 * One protocol's implied value, its range, its confidence and the working that produced them.
 * The same function scores every protocol: nothing here reads a name.
 */
export function valuate(p: SnapshotProtocol, snapshot: Snapshot, comps: Comparable[], global: Pool): Valuation {
  const pool = poolFor(p, comps, global);
  const ratio = shrunkMedian(pool, global);
  const age = ageDays(snapshot.as_of, p.listed_at);
  const growth = p.change_7d;

  const sizeMult = clamp(Math.pow(p.tvl_usd / 1e8, MODEL.size_elasticity), MODEL.size_floor, MODEL.size_ceiling);
  const growthMult = 1 + MODEL.growth_weight * Math.tanh(clamp(growth ?? 0, MODEL.growth_floor, MODEL.growth_ceiling) / MODEL.growth_damping);
  const ageMult = age === null ? 1 : MODEL.age_floor + MODEL.age_range * clamp(Math.log1p(age) / Math.log1p(MODEL.age_full_days), 0, 1);
  const chainMult = Math.min(MODEL.chain_ceiling, 1 + MODEL.chain_weight * Math.log(Math.max(1, p.chains.length)));
  const adj = sizeMult * growthMult * ageMult * chainMult;

  const implied = Math.max(1, Math.round(p.tvl_usd * ratio * adj));
  // The range keeps the pool's middle-half spread around the multiple actually applied, so the
  // shrunk median always sits inside it; a thin pool is widened rather than trusted.
  const spreadLow = pool.median > 0 ? Math.min(1, pool.p25 / pool.median) : 0.6;
  const spreadHigh = pool.median > 0 ? Math.max(1, pool.p75 / pool.median) : 1.7;
  const widen = pool.n < 4 ? 1.25 : 1;
  let low = Math.max(1, Math.round(implied * Math.pow(spreadLow, widen)));
  let high = Math.max(1, Math.round(implied * Math.pow(spreadHigh, widen)));
  if (high <= low) {
    low = Math.max(1, Math.round(implied * 0.75));
    high = Math.round(implied * 1.35);
  }

  const adjustments: Adjustment[] = [
    { key: 'size', label: 'TVL scale', mult: sizeMult, detail: `(${usd(p.tvl_usd)} / $100M) ^ ${MODEL.size_elasticity}, kept in ${MODEL.size_floor}..${MODEL.size_ceiling}` },
    {
      key: 'growth',
      label: '7-day growth, damped',
      mult: growthMult,
      detail: growth === null ? 'no seven-day record: neutral, and the confidence is lower' : `${pct(growth)} clamped to ${MODEL.growth_floor}..${MODEL.growth_ceiling}, tanh-damped at ${MODEL.growth_weight} weight`,
    },
    {
      key: 'age',
      label: 'Age with no token (log)',
      mult: ageMult,
      detail: age === null ? 'no listed_at record: neutral, and the confidence is lower' : `${age} days listed, log-scaled to ${MODEL.age_full_days} days`,
    },
    { key: 'chains', label: 'Chain spread', mult: chainMult, detail: `${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}, log-weighted at ${MODEL.chain_weight} and capped at ${MODEL.chain_ceiling}` },
  ];

  const steps: ValuationStep[] = [
    { n: 1, label: 'TVL', value: usd(p.tvl_usd), detail: 'the snapshot\'s tvl_usd, in whole dollars' },
    { n: 2, label: 'Comparable multiple', value: mult(ratio), detail: `${pool.level} pool "${pool.label}": median ${mult(pool.median)} of ${pool.n} usable peers (${pool.raw_n} raw, IQR-trimmed), shrunk toward the global ${mult(global.median)} by ${SHRINK_K}` },
    { n: 3, label: 'Base', value: usd(p.tvl_usd * ratio), detail: 'TVL x comparable multiple' },
    { n: 4, label: 'TVL scale', value: mult(sizeMult), detail: adjustments[0]!.detail },
    { n: 5, label: 'Growth', value: mult(growthMult), detail: adjustments[1]!.detail },
    { n: 6, label: 'Age', value: mult(ageMult), detail: adjustments[2]!.detail },
    { n: 7, label: 'Chains', value: mult(chainMult), detail: adjustments[3]!.detail },
    { n: 8, label: 'Implied value', value: usd(implied), detail: `middle estimate; the P25-P75 range is ${usd(low)} to ${usd(high)}; the entry's claim, not a price` },
  ];

  const conf = confidenceParts(p, pool, age);
  return { implied, low, high, confidence: conf.score, confidence_parts: conf.parts, ratio, pool, age_days: age, growth_pct: growth, adjustments, peers: peersFor(p, comps), steps };
}

// ------------------------------------------------------------------ formatting

/** A grouped whole number: 1234567 -> 1,234,567. */
export function group(n: number): string {
  const s = String(Math.round(Math.abs(n)));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ',';
    out += s[i];
  }
  return (n < 0 ? '-' : '') + out;
}

/** A dollar amount in the shortest honest form: $1.23B, $45.6M, $789K, $123. */
export function usd(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return 'n/a';
  const a = Math.abs(n);
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/** A dollar amount with every digit: $12,345,678. */
export function usdExact(n: number | null): string {
  return n === null || !Number.isFinite(n) ? 'n/a' : `$${group(n)}`;
}

/** A percentage with its sign: +5.77%. */
export function pct(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return 'n/a';
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

/** A multiplier: x1.234. */
export function mult(n: number): string {
  return `x${n.toFixed(3)}`;
}
