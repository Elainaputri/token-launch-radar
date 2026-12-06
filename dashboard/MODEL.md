# The radar's value model

The board ranks pre-token protocols by an **implied value**: what a token would be worth if the
protocol's record stayed as it is. It is this entry's own claim, never a price and never a
prediction that a token is issued. Every figure comes from the sealed snapshot; no protocol name
is special-cased.

## 1. The comparable multiple

A protocol that already records a token gives the market's own multiple:

    ratio = mcap_usd / tvl_usd        (token-bearing protocols, TVL > 0)

For a pre-token protocol the pool is chosen in this order, and the level used is shown on every
row and in its detail view:

1. **category**: token-bearing protocols with the same DefiLlama category;
2. **family**: the category's relatives, when the category has fewer than 4 usable peers
   (credit, capital allocation, trading, real assets, staking, rails, ai, services). Risk Curators,
   Onchain Capital Allocators, Yield and Yield Aggregators share capital allocation, so a small
   category meets a real peer group before it ever reaches the whole market; CDP shares credit
   with lending and stable assets, Dexs shares trading with derivatives and perps;
3. **global**: every token-bearing protocol, when even the family is thin.

Each pool is trimmed by IQR (values outside Q1-1.5xIQR .. Q3+1.5xIQR are dropped), then its median
is taken. Small samples are shrunk toward the global median with weight `n/(n+4)`, so one peer can
never set a multiple on its own. The P25-P75 of the pool is kept for the range.

## 2. Documented adjustments

    implied = round( TVL x multiple
                     x size x growth x age x chains )

| Adjustment | Formula | Why |
| --- | --- | --- |
| Size | `(TVL / 100M) ^ -0.12`, clamped to 0.70..1.60 | In this snapshot the median mcap/TVL falls as TVL rises (about -0.4 raw elasticity across size buckets); the model damps it to -0.12 because the multiple is already drawn from same-category peers. |
| Growth | `1 + 0.25 x tanh(clamp(change_7d, -80, 80) / 30)` | A week of TVL growth is noisy; tanh damps it so +300% cannot triple a row. |
| Age | `0.85 + 0.30 x min(1, log1p(age) / log1p(1460))` | Time listed with no token is the best record of a protocol that has run without one; the effect is log-scaled and stops at four years. |
| Chains | `1 + 0.04 x ln(chains)`, capped at 1.15 | A protocol on many chains reaches more users, with diminishing returns. |

Missing fields are neutral (`change_7d` or `listed_at` absent: the multiplier is 1) and lower the
confidence instead of inventing a value.

## 3. Range and confidence

- **Range**: the pool's P25-P75 spread is applied around the multiple actually used, so the middle
  estimate always sits inside it; a pool thinner than 4 peers is widened by 25%.
- **Confidence** (20..96) is computed per protocol, not per pool, and every component is listed in
  the detail view: it starts at 92 and falls with the pool's fallback level (family -12, market
  -24), a thin sample (up to -8 as the peer count falls below 8), a wide peer spread (IQR/median
  over 0.8: -6, over 1.5: -12), a volatile seven-day change (|change| over 10%: -2, over 25%: -6,
  over 50%: -10), a young listing (under 180 days: -8, under a year: -4), a single chain (-4), a
  small TVL (under $25M: -3, under $10M: -6), no category (-10), no chains (-5), and a missing
  growth or listing record (-8 each). Two RWA protocols with the same pool can therefore differ:
  one with a -72% week and a fresh listing scores lower than an old, steady one.

- **Possible parent token**: a row whose name reads as a stable asset, begins with the chain it
  runs on, or contains a protocol whose token already trades is flagged as a possible product of
  an existing token (13 rows in this snapshot, USDD, Bittensor dTAO and Plume Vaults among them).
  It stays on the board, because the watchlist's coverage is the gate's, and loses 12 points of
  confidence; the flag is a heuristic to check, never a fact, and the snapshot still records no
  token for it.

## 4. What is ranked

The 40 watchlist slugs are always rows. Below the floor the radar adds pre-token protocols that
are real subjects: not CEX, not Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking or
Restaked BTC records, no version marker, no exchange name, and no whole word wrapped, staked or
staking. Protocols that record a token are kept apart: they set the comparables and are shown in
their own table, never ranked.

## 5. Determinism and sensitivity

The output is a pure function of the snapshot: no clock, no randomness, every sort ends in the
slug. The program runs twice in the grade and must write the same bytes.

A ±10% change of each constant (24 perturbations, `tools/sensitivity.mjs`) leaves the ranking
essentially unchanged: Spearman rank correlation 0.9997 to 1.0000, mean rank shift at most 0.63,
and the top ten keeps 9 or 10 of its members in every case. The weakest perturbation is the chain
ceiling at x0.9.

## 6. Limits

The multiple is a market average, not a promise: a protocol's token may never launch, may launch
with a different supply, or may be worth far less than its peers. A category with one comparable
gets a wide range and a low confidence on purpose. Nothing here is investment advice.
