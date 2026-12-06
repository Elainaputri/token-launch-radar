// From the snapshot to the board the dashboard renders.
//
// The watchlist is the floor: every one of its slugs is a row. Below it, the radar adds the
// pre-token protocols that are real subjects, not wrapped, staked or bridged products of a token
// that already trades. Protocols whose token trades are kept apart as comparables, never ranked.

import { comparables, globalPool, median, recordsNoToken, tokenTrades, usd, valuate, MODEL } from './model.ts';
import type { Comparable, Pool, Snapshot, SnapshotProtocol, Valuation } from './model.ts';
import { farmPlan } from './farm.ts';

/** One ranked row: the gate's fields plus what the detail view explains. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  implied_value_usd: number;
  confidence: number;
  range_low_usd: number;
  range_high_usd: number;
  comparable_ratio: number;
  comparable_level: string;
  comparable_label: string;
  comparable_n: number;
  age_days: number | null;
  farm_steps: string[];
  effort: number;
  capital_usd: number;
  hold_days: number;
  risks: string[];
  parent_hint: ParentHint | null;
  confidence_parts: { label: string; delta: number }[];
}

/** Why a row may already have a parent token: a stable asset, a chain-branded product, a name overlap. */
export interface ParentHint {
  kind: 'stable' | 'chain' | 'name';
  reason: string;
  matches: string[];
}

/**
 * A heuristic, clearly labelled as one: a row whose name reads as a stable asset, begins with the
 * chain it runs on, or contains a protocol whose token already trades may be a product of a token
 * that exists. It never removes the row: the watchlist's coverage is the gate's, and the snapshot
 * still records no token for it.
 */
export function parentHint(p: SnapshotProtocol, snapshot: Snapshot): ParentHint | null {
  const stableName = /\bUSD[A-Za-z]{0,4}\b/.test(p.name) || /(^|\s)(USD|DAI|EURC?)(\s|$)/i.test(p.name);
  const stableCategory = ['Stablecoin Issuer', 'Stablecoin Wrapper', 'Dual-Token Stablecoin', 'Algo-Stables'].includes(p.category ?? '');
  if (stableName || stableCategory) {
    return { kind: 'stable', reason: `its name or category reads as a stable asset (${p.category ?? 'no category'}), and a stable asset is usually issued by a team that already holds a token`, matches: [] };
  }
  const first = p.name.split(/\s+/)[0]!.toLowerCase();
  if (first.length >= 4 && p.category !== 'Chain') {
    const chain = p.chains.find((c) => c.split(' ')[0]!.toLowerCase() === first);
    if (chain !== undefined) {
      const siblings = snapshot.protocols.filter((x) => x.chains.includes(chain) && tokenTrades(x));
      if (siblings.length > 0) {
        return { kind: 'chain', reason: `its name begins with ${first}, the chain it runs on, where ${siblings.length} protocols already record a token (${siblings.slice(0, 3).map((x) => x.name).join(', ')})`, matches: siblings.slice(0, 3).map((x) => x.name) };
      }
    }
  }
  const hay = ` ${p.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const matches: string[] = [];
  for (const t of snapshot.protocols) {
    if (!tokenTrades(t)) continue;
    const n = t.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (n.length >= 5 && hay.includes(` ${n} `)) matches.push(t.name);
  }
  if (matches.length > 0) {
    return { kind: 'name', reason: `its name contains ${matches.slice(0, 3).join(', ')}, protocols whose tokens already trade in this snapshot`, matches: matches.slice(0, 3) };
  }
  return null;
}

/** A protocol whose token trades: a comparable and a market fact, never a rank. */
export interface LiveRow {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number | null;
}

/** The header's figures: counts, totals and the pools the multiples came from. */
export interface RadarSummary {
  watchlist_size: number;
  watchlist_covered: number;
  board_size: number;
  early_size: number;
  live_size: number;
  total_implied_usd: number;
  median_implied_usd: number;
  mean_confidence: number;
  top_category: string;
  top_category_count: number;
  top_category_implied_usd: number;
  categories: { name: string; count: number; implied_usd: number }[];
  chains: { name: string; count: number }[];
  pools: { category: number; family: number; global: number };
  global_median: number;
}

/** Everything the page reads: the ranked rows, the live set and the summary. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: typeof MODEL;
  summary: RadarSummary;
  rows: (BoardRow & { peers: Valuation['peers']; steps: Valuation['steps']; adjustments: Valuation['adjustments'] })[];
  live: LiveRow[];
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/i;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Categories that are a product of another protocol's token, not a protocol waiting on one. */
const PRODUCT_CATEGORY = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol is a subject the radar may rank beside the watchlist. */
export function isSubject(p: SnapshotProtocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORY.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (EXCHANGE_NAME.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  return true;
}

/** Why a board would not pass the gate's board rows, or null when it does. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, not 100 to 4000`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const seen = new Set<string>();
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (r.rank !== i + 1) return `row ${i + 1} has rank ${r.rank}`;
    if (seen.has(r.slug)) return `${r.slug} appears twice`;
    seen.add(r.slug);
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (i > 0 && r.implied_value_usd > board[i - 1]!.implied_value_usd) return `${r.slug} outranks ${board[i - 1]!.slug} on implied value`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const step of r.farm_steps) if (step.trim().length < 20 || step.trim().length > 600) return `${r.slug} has a farm step of ${step.trim().length} characters`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'every row shares one implied value';
  return null;
}

/**
 * The whole radar: the ranked board, the page's data and the pools behind it.
 * The same snapshot always gives the same board: every sort ends in the slug.
 */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; data: RadarData; global: Pool } {
  const comps = comparables(snapshot);
  if (comps.length < 5) throw new Error('the snapshot holds too few token-bearing protocols to draw a comparable from');
  const global = globalPool(comps);

  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const subjects = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p !== undefined) subjects.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (p.tvl_usd < snapshot.floor_usd && !subjects.has(p.slug) && isSubject(p)) subjects.set(p.slug, p);
  }

  const scored = [...subjects.values()].map((p) => ({ p, v: valuate(p, snapshot, comps, global) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || b.v.confidence - a.v.confidence || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));

  const rows = scored.map(({ p, v }, i) => {
    const plan = farmPlan(p, v.age_days, v.implied);
    const hint = parentHint(p, snapshot);
    if (hint !== null) {
      v.confidence = Math.max(20, Math.min(96, v.confidence - 12));
      v.confidence_parts.push({ label: `possible parent token: ${hint.reason}`, delta: -12 });
    }
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      implied_value_usd: v.implied,
      confidence: v.confidence,
      range_low_usd: v.low,
      range_high_usd: v.high,
      comparable_ratio: v.ratio,
      comparable_level: v.pool.level,
      comparable_label: v.pool.label,
      comparable_n: v.pool.n,
      age_days: v.age_days,
      farm_steps: plan.steps,
      effort: plan.effort,
      capital_usd: plan.capital_usd,
      hold_days: plan.hold_days,
      risks: plan.risks,
      parent_hint: hint,
      confidence_parts: v.confidence_parts,
      peers: v.peers,
      steps: v.steps,
      adjustments: v.adjustments,
    };
  });

  const live: LiveRow[] = snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort((a, b) => b.mcap_usd! - a.mcap_usd! || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .map((p) => ({ slug: p.slug, name: p.name, symbol: p.symbol, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d, ratio: p.mcap_usd! / p.tvl_usd }));

  const categories = new Map<string, { count: number; implied: number }>();
  for (const r of rows) {
    const key = r.category ?? 'Other';
    const at = categories.get(key) ?? { count: 0, implied: 0 };
    categories.set(key, { count: at.count + 1, implied: at.implied + r.implied_value_usd });
  }
  const categoryList = [...categories.entries()]
    .map(([name, v]) => ({ name, count: v.count, implied_usd: v.implied }))
    .sort((a, b) => b.count - a.count || b.implied_usd - a.implied_usd || (a.name < b.name ? -1 : 1));
  const chainCounts = new Map<string, number>();
  for (const r of rows) for (const c of r.chains) chainCounts.set(c, (chainCounts.get(c) ?? 0) + 1);
  const chainList = [...chainCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
  const pools = { category: 0, family: 0, global: 0 };
  for (const r of rows) pools[r.comparable_level as keyof typeof pools] += 1;
  const watchlistSet = new Set(snapshot.watchlist);
  const implied = rows.map((r) => r.implied_value_usd);
  const top = categoryList[0]!;

  const summary: RadarSummary = {
    watchlist_size: snapshot.watchlist.length,
    watchlist_covered: rows.filter((r) => watchlistSet.has(r.slug)).length,
    board_size: rows.length,
    early_size: rows.filter((r) => !watchlistSet.has(r.slug)).length,
    live_size: live.length,
    total_implied_usd: implied.reduce((a, b) => a + b, 0),
    median_implied_usd: Math.round(median(implied) ?? 0),
    mean_confidence: Math.round(rows.reduce((a, r) => a + r.confidence, 0) / rows.length),
    top_category: top.name,
    top_category_count: top.count,
    top_category_implied_usd: top.implied_usd,
    categories: categoryList,
    chains: chainList,
    pools,
    global_median: global.median,
  };

  const data: RadarData = { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model: MODEL, summary, rows, live };
  return { board: rows, data, global };
}

/** The page's data as one script: no fetch, no network, every byte it shows in the file. */
export function dataScript(data: RadarData): string {
  return `window.RADAR=${JSON.stringify(data)};\n`;
}

/** The headline the program prints, so a run says what it ranked. */
export function headline(data: RadarData): string {
  const s = data.summary;
  return `${s.board_size} protocols ranked (${s.watchlist_covered}/${s.watchlist_size} watchlist covered, ${s.early_size} early), total implied value ${usd(s.total_implied_usd)}, median ${usd(s.median_implied_usd)}, top category ${s.top_category} (${s.top_category_count})`;
}

