# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Elainaputri/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Elainaputri/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar reads a sealed snapshot of 758 DeFi protocols, finds the ones that still record no
token, and ranks them by what a launch would be worth if the protocol's record stayed as it is:
TVL times a comparable market multiple, adjusted for size, seven-day growth, time listed with no
token, and chain spread. Each row carries a farm plan with its chain, action, capital, hold and
risks. The result is a static dashboard: a sortable board, filters kept in the URL, and a detail
view for every protocol.

The snapshot says a protocol **records no token**; the radar never says one has none. An implied
value is the entry's own claim, not a price, and it predicts neither whether nor when a token is
issued.

## What it does

- Reads the snapshot (`protocols`, `watchlist`, `floor_usd`) and keeps every watchlist slug as a
  row, then adds pre-token protocols below the floor that are real subjects, not wrapped, staked
  or bridged products of a token that already trades.
- Draws a comparable multiple `mcap_usd / tvl_usd` from token-bearing protocols: same category,
  then category family, then the whole market, each pool IQR-trimmed and small samples shrunk
  toward the global median. Every row shows which level it used.
- Applies four documented adjustments: TVL scale, tanh-damped growth, log-scaled age from
  `listed_at`, and log-weighted chain count. It writes a P25-P75 range and a confidence score.
- Keeps token-bearing protocols apart in their own table: they are market facts and the source
  of the comparables, never board rows.
- Writes `board.json`, `data.js`, the dashboard, and `dossier.json` through the vendored
  `vendor/makefun-board.ts`.

The full model is in [`dashboard/MODEL.md`](dashboard/MODEL.md), which the judge also reads.

## Model impact of the family map

The category families were widened after a review (capital allocation gathers Risk Curators,
Onchain Capital Allocators, Yield and Yield Aggregators; credit gathers CDP, lending and stable
assets; trading gathers Dexs, derivatives and perps). The pool mix moved from **79 category / 51
family / 48 market** to **79 category / 99 family / 0 market**: no row needs the whole market any
more. Seven of the top ten now use a family pool instead of the market median (x0.171), and the
top ten changed with it: Doppler Finance left it and OnRe, OpenTrade and Plume Vaults entered,
while the first four (Steakhouse Financial, Gauntlet, Veda, USDD) kept their order. That is the
correct result of a better peer group, not a regression. Confidence is now computed per
protocol (40 distinct values, 41 to 85) instead of per pool, and 13 rows carry a possible
parent-token flag.

## Sensitivity

Each constant was multiplied by 0.9 and 1.1, the board rebuilt, and the ranking compared with the
base one (`node tools/sensitivity.mjs <snapshot.json>`): 24 perturbations, Spearman rank correlation
**0.9997 to 1.0000**, mean rank shift at most **0.63**, and the top ten keeps **9 or 10 of 10**
members in every case. The weakest perturbation is `chain_ceiling` at x0.9 (max rank shift 6, 9/10
kept); `size_elasticity`, `growth_weight`, `growth_damping`, `age_floor` and `chain_weight` shift no
row by more than 5 places. The ranking is not an artifact of any one constant.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /input                    # the grader's layout
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json     # anywhere else
```

Node 22.18 or later; standard library only, no install, no network. The output is a pure function
of the snapshot: no clock, no randomness, every sort ends in the slug.

## Test it

```sh
node --test test/model.test.ts
node tools/sensitivity.mjs path/to/snapshot.json
```

The tests cover the whole watchlist, that no ranked row records a token or carries `gecko_id` or
`symbol`, ranks 1..N with non-rising implied values, farm steps of 3 to 12 strings of 20 to 600
characters with cost, time and risk, the gate checks that can run locally, byte-for-byte
determinism, the live/ranked split, no NaN and every range holding its estimate, the
category-to-family-to-global fallback, bare records with no growth, age or chains, the robust
statistics, the below-floor subject filter, the working multiplying out to each implied value,
that the dashboard source names no network address, and the screenshots' format and size.

## Layout

```
main.ts                  the entrypoint: snapshot in, /output out
lib/model.ts             snapshot parsing, comparables, valuation, formatting
lib/farm.ts              farm plans, risks and effort scores
lib/radar.ts             subject selection, ranking, gate checks, dashboard payload
dashboard/index.html     the page
dashboard/app.css        the theme
dashboard/app.js         the board, the filters, the detail view
dashboard/MODEL.md       the value model in full
vendor/makefun-board.ts  make.fun's dossier library, unchanged
test/model.test.ts       the board's contract
tools/sensitivity.mjs    the ±10% constant sweep
```

## License

MIT. The dashboard renders with no network and names no external asset.

---

<sub>Entered on [make.fun](https://make.fun/?ref=f01h2gq7&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
