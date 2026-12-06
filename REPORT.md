# REPORT: token-radar-01

## Result

**No submission was made.** The entry is built, verified, committed and pushed, but make.fun
refuses another entry from this account:

> makefun submit: not submitted, nothing was uploaded: No entries are left for this account in
> token-radar-01 (account reputation). The limit is not fixed for good: the site weighs every
> account again from time to time, and a total it lowered rises at once when a new weighing no
> longer holds the account to it, at no time it tells in advance. No step the account can take
> raises it.

The quota answer (`GET /api/competitions/token-radar-01/quota`), checked in three consecutive
rounds on 2026-12-06:

| Field | Value |
| --- | --- |
| entries_made / entries_kept | 8 / 6 |
| today's cap | 5, taken 0, 5 left (resets 2026-12-07T00:00Z) |
| hard limit | 40, 34 left |
| total | count withheld, `can_submit: false` (lowered by account reputation) |

Making another account is a disqualification under the rules, so it was not attempted. The entry
stays ready in case a later weighing raises the account's total.

## The entry

- **Repository**: https://github.com/Elainaputri/token-launch-radar (public, MIT)
- **Entry commit**: `63d3796d118c559784f2e1d4afaa484970d49e22` (verified on GitHub; earlier
  commits `a3052cb2...` and `54cc5170...` are superseded by it)
- **Title prepared for the form**: "Pre-token launch radar with comparable valuation"
- **Transcript bundle**: `/root/makefun/bundle.tar.gz`, 819,639 bytes, sha256
  `a54378a3ae70089d9f3c5248a88cd9e3e5ed5fb6b05be46982764c4a5e0b782c`, made with DeepSeek Harness
  declared (`--harness "DeepSeek Harness" --harness-version 0.2.3-alpha.3 --provider subq
  --model subq-savant-latest --effort default --instructions none --mcp none`); the system prompt
  is in-session, the opening prompt is typed.

## What was built

`main.ts` reads the sealed snapshot, ranks 178 pre-token protocols (all 40 watchlist slugs plus
138 early ones below the floor), writes `board.json` and `data.js`, copies the dashboard and the
three screenshots, and writes `dossier.json` with the vendored `vendor/makefun-board.ts`
(byte-identical to the kit's copy, sha256 `9ca51b6e...`).

The value model draws a comparable multiple `mcap/TVL` from token-bearing protocols of the same
category, then family, then the whole market, IQR-trimming each pool and shrinking small samples
toward the global median; it then applies documented size, growth, age and chain adjustments,
and states a P25-P75 range, a confidence score, 3 to 5 peers and a step-by-step working for every
protocol. Farm plans are category profiles with chain, action, capital, qualifying activity,
exit note, cost, time and risks, plus an effort score.

The dashboard is a dark, dense, sortable board with summary figures, filters (search, category,
chain, TVL, confidence) kept in the URL hash, a live-token table that follows the same filters,
and a two-column detail view with the working, peers, farm plan, effort and "why this rank".

## Verification

- `node main.ts`: 178 rows, watchlist 40/40, board gate checks pass; dossier 1,021,787 bytes
  (gate 1.5 MiB), dashboard source 53,555 bytes (cap 65,536), screenshots 184 KB / 330 KB /
  210 KB at 1440x900 (long side 1440, short side 900).
- `node --test test/model.test.ts`: 16 tests, 16 pass (the board's contract, the working
  multiplying out, no network address in the page, the screenshots' format).
- Sensitivity of every constant by x0.9 and x1.1 (24 runs): Spearman 0.9997 to 1.0000, top ten
  keeps 9 or 10 of 10.
- Kit check on the pushed commit and the bundle: 14 pass, 0 fail, 6 skip, 5 checked at
  submission; `thinking_reproduces` 74.9% (1764 of 2353 lines), `main.ts` 63 authored lines,
  `thinking_revised` from 7 messages on `dashboard/app.js`, `thinking_turns` 99,
  `transcripts_run_record` pass, `thinking_own_work` pass.

## Scores

None: no submission was accepted, so there is no dev grade, no judge rate and no submit to roll
back. The account's six earlier kept entries in this competition remain its standing entries;
this session could not add to them.

## Remaining weaknesses

- **The quota blocker** above: nothing in the work can change it; the site says no step of the
  account raises the total, and only a later reweighing can.
- **Visual QA was programmatic, not by eye**: this model reads no images, so the screenshots were
  checked through the DOM (no NaN/undefined text, no clipped or overflowing element, no element
  past the viewport, WCAG AA contrast all passing), not by looking at the pixels.
- **Thin comparables**: many categories have one to three token-bearing peers, so 48 of 178 rows
  use the global pool and carry the lowest confidence (about 56); the range and the confidence
  column say so rather than hiding it.
- **The farm plans are derived, not protocol-specific research**: they are honest about being
  assumptions from category, chains, TVL and age, and mark no invented points program or URL.
- **The detail screenshot shows all peers and only the first farm steps**; the plan's remaining
  steps are in the drawer below the fold and in the source.

## If the account's total is raised

```sh
cd ~/makefun/kit
node cli/makefun.mjs submit --competition token-radar-01 \
  --repo-url https://github.com/Elainaputri/token-launch-radar \
  --commit 63d3796d118c559784f2e1d4afaa484970d49e22 \
  --title "Pre-token launch radar with comparable valuation" \
  --bundle ~/makefun/bundle.tar.gz \
  --keypair ~/.makefun/keypairs/https_make.fun.json
```
