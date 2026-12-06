# REPORT: token-radar-01

## Result

**No submission was made.** make.fun refuses another entry from this account in token-radar-01
(account reputation: `entries_made` 8, `entries_kept` 6, `can_submit: false`, the total's count
withheld while the daily cap and hard limit are not the cause). It was checked in three
consecutive goal rounds and a submit attempt was refused with "No entries are left for this
account in token-radar-01 (account reputation)... No step the account can take raises it."
Making another account is a disqualification, so it was not attempted, and no further submit was
tried after that.

## The entry

- **Repository**: https://github.com/Elainaputri/token-launch-radar (public, MIT)
- **Entry commit**: `6028ddfb0e1f1907d3b0505b22f060cf2838185c` (pushed; earlier commits
  `a3052cb2...`, `54cc5170...`, `63d3796d...` and `ac8c6412...` are superseded)
- **Transcript bundle**: rebuilt from the final commit with DeepSeek Harness declared
  (`--harness "DeepSeek Harness" --harness-version 0.2.3-alpha.3 --provider subq --model
  subq-savant-latest --effort default --instructions none --mcp none`), at
  `/root/makefun/bundle.tar.gz`; the system prompt is in-session and the opening prompt is typed.
  `bundle` prints the file's final sha256.

## What was built

`main.ts` reads the sealed snapshot, ranks 178 pre-token protocols (all 40 watchlist slugs plus
138 early ones below the floor), writes `board.json` and `data.js`, copies the dashboard and the
three screenshots, and writes `dossier.json` with the vendored `vendor/makefun-board.ts`
(byte-identical to the kit's copy, sha256 `9ca51b6e...`).

The value model draws a comparable multiple `mcap/TVL` from token-bearing protocols: the same
category, then its family, then the whole market, each pool IQR-trimmed and small samples shrunk
toward the global median. The family map was widened in review, so the pool mix is now 79
category / 99 family / 0 market. Four documented adjustments follow (size, damped growth,
log age, chain spread), then a P25-P75 range, a per-protocol confidence score with its
components, 3 to 5 peers labelled by pool, and a step-by-step working.

Farm plans are category profiles: RWA access, ticket and redemption window; DEX range,
rebalancing and impermanent loss; CDP collateral ratio, mint/repay and depeg; Risk Curator vault
choice and underlying market risk; and the rest. The chain is named once, and no URL or points
program is invented.

The dashboard is a dark, dense board: summary figures, filters (search, category, chain, TVL,
confidence) in the URL hash, a live-token table that follows the same filters, a possible-parent
hint, and a two-column detail view with the working, peers, farm plan, confidence components and
"why this rank". The board shows 20 full rows at 1440x900.

## Verification

- `node main.ts`: 178 rows, watchlist 40/40; dossier 1,229,696 bytes (gate 1.5 MiB), text 58,589
  bytes uncut (cap 65,536), board 804,491 bytes; screenshots 251 KB / 354 KB / 270 KB at 1440x900.
- `node --test test/model.test.ts`: 16 tests, 16 pass.
- Sensitivity of every constant by x0.9 and x1.1 (24 runs): Spearman 0.9997 to 1.0000, top ten
  keeps 9 or 10 of 10, mean rank shift at most 0.63.
- Kit check on `6028ddf` and its bundle: **14 passed, 0 failed**, 6 skipped, 5 checked at
  submission; `thinking_reproduces` 75.2% (1861 of 2474 lines), `main.ts` 63 authored lines,
  `thinking_revised` from 10 messages on `lib/model.ts`, `thinking_turns` 133,
  `transcripts_run_record` pass, `thinking_own_work` pass.

## Scores

None: no submission was accepted, so there is no dev grade and no judge rate. The account's six
earlier kept entries in this competition remain its standing entries.

## Remaining weaknesses

- **The quota blocker**: only a later make.fun reweighing of the account can raise it.
- **Visual QA is programmatic, not by eye**: this model reads no images, so the screenshots were
  checked through the DOM (no NaN/undefined text, no clipped element, nothing past the viewport,
  WCAG AA contrast), not by looking at the pixels.
- **Every row now uses a category or family pool**: with 0 market rows, a category whose family is
  broad (capital allocation) may get a multiple from peers that are only loosely alike; the peer
  table and the confidence score show which peers were used and how wide the spread is.
- **The parent-token flag is a heuristic**: 13 rows are flagged from a name or a chain, so a false
  positive is possible; it only lowers confidence and never removes a row.
- **Farm plans are derived, not protocol-specific research**: they mark their assumptions and
  invent no points program or URL.

## If the account's total is raised

```sh
cd ~/makefun/kit
node cli/makefun.mjs submit --competition token-radar-01 \
  --repo-url https://github.com/Elainaputri/token-launch-radar \
  --commit 6028ddfb0e1f1907d3b0505b22f060cf2838185c \
  --title "Pre-token launch radar with comparable valuation" \
  --bundle ~/makefun/bundle.tar.gz \
  --keypair ~/.makefun/keypairs/https_make.fun.json
```
