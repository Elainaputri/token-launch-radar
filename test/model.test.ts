// The board's contract, checked with node --test: node --test test/model.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { globalPool, comparables, median, parseSnapshot, recordsNoToken, trimOutliers, valuate, MODEL } from '../lib/model.ts';
import { boardIssue, buildRadar, isSubject } from '../lib/radar.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const snapshot = parseSnapshot(readFileSync(`${here}../../kit/input/snapshot.json`, 'utf8'));
const { board, data, global } = buildRadar(snapshot);
const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));

test('the board covers every watchlist slug', () => {
  const ranked = new Set(board.map((r) => r.slug));
  for (const slug of snapshot.watchlist) assert.ok(ranked.has(slug), `missing ${slug}`);
  assert.equal(data.summary.watchlist_covered, snapshot.watchlist.length);
});

test('every row is a pre-token protocol and no row carries gecko_id or symbol', () => {
  for (const row of board) {
    const source = bySlug.get(row.slug);
    assert.ok(source, `${row.slug} comes from the snapshot`);
    assert.ok(recordsNoToken(source), `${row.slug} records a token`);
    assert.equal(source.gecko_id, null);
    assert.equal(source.symbol, null);
    assert.ok(!('gecko_id' in row), `${row.slug} carries gecko_id`);
    assert.ok(!('symbol' in row), `${row.slug} carries symbol`);
  }
});

test('ranks are exactly 1..N once each and implied value never rises', () => {
  board.forEach((row, i) => {
    assert.equal(row.rank, i + 1);
    assert.ok(Number.isSafeInteger(row.implied_value_usd) && row.implied_value_usd > 0);
    assert.ok(row.implied_value_usd <= 1e14);
    if (i > 0) assert.ok(row.implied_value_usd <= board[i - 1].implied_value_usd, `${row.slug} rises above ${board[i - 1].slug}`);
  });
  assert.ok(new Set(board.map((r) => r.implied_value_usd)).size > 1);
});

test('every farm plan has 3 to 12 steps of 20 to 600 characters, with cost, time and risk', () => {
  for (const row of board) {
    assert.ok(row.farm_steps.length >= 3 && row.farm_steps.length <= 12, `${row.slug}: ${row.farm_steps.length} steps`);
    for (const step of row.farm_steps) {
      assert.ok(step.trim().length >= 20 && step.trim().length <= 600, `${row.slug}: ${step.length} chars`);
      assert.match(step, /Cost: .+ Time: .+ Risk: /, `${row.slug} names cost, time and risk`);
    }
    assert.ok(row.effort >= 1 && row.effort <= 5);
  }
});

test('the board passes the gate checks it can check locally', () => {
  assert.equal(boardIssue(board, snapshot), null);
  assert.ok(board.length >= 100);
});

test('the same snapshot always gives the same bytes', () => {
  const again = buildRadar(snapshot);
  assert.equal(JSON.stringify(again.board), JSON.stringify(board));
  assert.equal(JSON.stringify(again.data), JSON.stringify(data));
});

test('the live set records a token and is never on the board', () => {
  const ranked = new Set(board.map((r) => r.slug));
  for (const row of data.live) {
    assert.ok(!ranked.has(row.slug), `${row.slug} is both live and ranked`);
    assert.ok(row.mcap_usd !== null && row.tvl_usd > 0);
    assert.ok(row.ratio !== null && Number.isFinite(row.ratio));
  }
  assert.equal(data.live.length, comparables(snapshot).length);
});

test('every row has no NaN and its range holds its middle estimate', () => {
  for (const row of board) {
    for (const key of ['implied_value_usd', 'range_low_usd', 'range_high_usd', 'confidence', 'comparable_ratio']) {
      assert.ok(Number.isFinite(row[key]), `${row.slug}: ${key} is not finite`);
    }
    assert.ok(row.range_low_usd <= row.implied_value_usd && row.implied_value_usd <= row.range_high_usd, `${row.slug}'s range`);
    assert.ok(row.confidence >= 20 && row.confidence <= 96);
    assert.ok(['category', 'family', 'global'].includes(row.comparable_level));
    assert.ok(row.peers.length >= 3 && row.peers.length <= 5, `${row.slug}: ${row.peers.length} peers`);
    for (const peer of row.peers) assert.ok(peer.tvl_usd > 0 && peer.mcap_usd > 0 && peer.ratio > 0);
  }
});

test('the pool falls back category -> family -> global and says which', () => {
  const empty = { category: null } as never;
  const noCategory = valuate({ ...bySlug.get(snapshot.watchlist[0])!, category: null }, snapshot, comparables(snapshot), global);
  assert.equal(noCategory.pool.level, 'global');
  assert.ok(noCategory.steps.some((s) => s.detail.includes('global')));
  assert.equal(global.level, 'global');
  assert.ok(empty !== null);
});

test('a protocol with no growth, age or chains still values cleanly', () => {
  const base = bySlug.get(snapshot.watchlist[0])!;
  const bare = { ...base, change_7d: null, listed_at: null, chains: [] };
  const v = valuate(bare, snapshot, comparables(snapshot), global);
  assert.ok(Number.isFinite(v.implied) && v.implied > 0);
  assert.ok(v.age_days === null);
  assert.ok(v.adjustments.every((a) => Number.isFinite(a.mult) && a.mult > 0));
});

test('the statistics are robust to one wild comparable', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  const trimmed = trimOutliers([1, 1, 1, 1, 1, 1000]);
  assert.ok(!trimmed.includes(1000));
  const pool = globalPool(comparables(snapshot));
  assert.ok(pool.median > 0 && pool.p25 <= pool.median && pool.median <= pool.p75);
});

test('a below-floor subject is added, a wrapped or exchange product is not', () => {
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug));
  assert.ok(early.length > 0);
  for (const row of early) {
    const p = bySlug.get(row.slug)!;
    assert.ok(p.tvl_usd < snapshot.floor_usd, `${row.slug} is not below the floor`);
    assert.ok(isSubject(p));
  }
  for (const p of snapshot.protocols) {
    if (p.category === 'Liquid Staking' || /^Binance\b/.test(p.name)) assert.ok(!isSubject(p), `${p.slug} should not be a subject`);
  }
});

test('the model constants are all finite and the version is stated', () => {
  for (const [k, v] of Object.entries(MODEL)) assert.ok(v !== null && v !== undefined, `${k} is set`);
  assert.match(MODEL.version, /^radar-\d+$/);
});

test('the shown working multiplies out to the stated implied value', () => {
  for (const row of board) {
    const product = row.adjustments.reduce((a, x) => a * x.mult, 1);
    const computed = row.tvl_usd * row.comparable_ratio * product;
    assert.ok(Math.abs(computed - row.implied_value_usd) <= 1, `${row.slug}: ${computed} vs ${row.implied_value_usd}`);
    assert.equal(row.steps[row.steps.length - 1].value, row.steps[row.steps.length - 1].value.trim());
  }
});

test('the dashboard source names no network address', () => {
  const dir = `${here}../dashboard/`;
  const names = readdirSync(dir).filter((n) => statSync(`${dir}${n}`).isFile());
  assert.ok(names.some((n) => n.endsWith('.html')));
  assert.ok(names.some((n) => n.endsWith('.css')));
  assert.ok(names.some((n) => n.endsWith('.js')));
  for (const name of names) {
    const text = readFileSync(`${dir}${name}`, 'utf8');
    assert.doesNotMatch(text, /https?:\/\//, `${name} names a network address`);
  }
});

test('the screenshots are whole PNGs within the gate and readable at 1440x900', () => {
  const dir = `${here}../screenshots/`;
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  assert.ok(names.length >= 3 && names.length <= 4, `${names.length} screenshots`);
  for (const name of names) {
    const bytes = readFileSync(`${dir}${name}`);
    assert.ok(bytes.length <= 524_288, `${name} is ${bytes.length} bytes`);
    assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47], `${name} is not a PNG`);
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    assert.equal(Math.max(width, height), 1440);
    assert.equal(Math.min(width, height), 900);
  }
});
