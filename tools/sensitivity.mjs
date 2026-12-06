// Sensitivity of the board to each model constant: multiply it by 0.9 and 1.1, rebuild, and
// compare the ranking with the base one. Run: node tools/sensitivity.mjs [snapshot.json]

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODEL, parseSnapshot } from '../lib/model.ts';
import { buildRadar } from '../lib/radar.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const snapshotPath = process.argv[2] ?? `${here}../../kit/input/snapshot.json`;
const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));

const base = buildRadar(snapshot).board;
const baseRank = new Map(base.map((r) => [r.slug, r.rank]));

/** Spearman's rank correlation between two rankings of the same slugs. */
function spearman(ranks) {
  const slugs = [...ranks.keys()];
  const n = slugs.length;
  let sum = 0;
  for (const slug of slugs) {
    const d = ranks.get(slug) - baseRank.get(slug);
    sum += d * d;
  }
  return 1 - (6 * sum) / (n * (n * n - 1));
}

const rows = [];
for (const key of Object.keys(MODEL)) {
  if (typeof MODEL[key] !== 'number') continue;
  const original = MODEL[key];
  for (const factor of [0.9, 1.1]) {
    MODEL[key] = original * factor;
    const board = buildRadar(snapshot).board;
    const ranks = new Map(board.map((r) => [r.slug, r.rank]));
    let maxShift = 0;
    let sumShift = 0;
    for (const [slug, rank] of ranks) {
      const shift = Math.abs(rank - baseRank.get(slug));
      maxShift = Math.max(maxShift, shift);
      sumShift += shift;
    }
    const top10 = board.slice(0, 10).filter((r) => baseRank.get(r.slug) <= 10).length;
    rows.push({ key, factor, spearman: spearman(ranks), maxShift, meanShift: sumShift / ranks.size, top10 });
    MODEL[key] = original;
  }
}

const pct = (n) => `${(n * 100).toFixed(1)}%`;
console.log('| Constant | Change | Spearman | Max rank shift | Mean shift | Top-10 kept |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.key} | x${r.factor} | ${r.spearman.toFixed(4)} | ${r.maxShift} | ${r.meanShift.toFixed(2)} | ${r.top10}/10 |`);
const worst = rows.reduce((a, b) => (b.spearman < a.spearman ? b : a));
const best = rows.reduce((a, b) => (b.spearman > a.spearman ? b : a));
console.log(`\n${rows.length} perturbations: Spearman from ${worst.spearman.toFixed(4)} (${worst.key} x${worst.factor}) to ${best.spearman.toFixed(4)} (${best.key} x${best.factor}).`);
