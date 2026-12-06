# RUNLOG

Decisions, doubts and QA rounds for token-radar-01. Newest round at the bottom.

## Decisions

- **Board subjects**: the 40 watchlist slugs are always rows; below the floor the radar adds
  pre-token protocols that are real subjects (no CEX, bridge, staking or restaking category, no
  version marker, no exchange name, no wrapped/staked/staking word). 178 rows in all.
- **Value model**: comparables of token-bearing protocols, `mcap/tvl`, IQR-trimmed, category then
  family then global, shrunk toward the global median by sample size; four documented adjustments;
  a P25-P75 range and a confidence score. See `dashboard/MODEL.md`.
- **Claim file**: `.makefun/owner.json` names the wallet the local keypair holds (`HuQuz...`),
  which is on the account, so the repository is proven the account's whichever sign-in it uses.
- **Kit levels**: the kit copy says level 129 while the site is at 131; no newer kit was available
  locally, so the entry uses this one and the site's own checks at submission.

## QA round 1: five biggest weaknesses

Judged from the screenshots' DOM, the source and the criteria, since this model reads no images.

1. **Farm plans are one skeleton.** Every protocol got the same six steps; only the action
   sentence and two risk nouns changed. A judge would read them as a template, and criterion 3
   asks for concrete steps, not slogans.
2. **The model is invisible on the board screenshot.** The formula panel sits under 178 rows, so
   the first screenshot shows ranks but not the value model that produced them.
3. **The fallback level is an unlabeled dot.** The mission asks for the fallback level to be
   shown; a colored dot with a hover title shows nothing in a screenshot.
4. **No range at a glance.** The P25-P75 interval exists in the data and the detail view but the
   board shows only the middle estimate, so the board hides its own uncertainty.
5. **The pre-token / live separation is only behind a tab.** Criterion 2 asks the board to
   separate protocols whose token trades from those still to come; the board's own screen never
   says that 128 token-bearing protocols were set aside as comparables.

## QA round 1: fixes

1. Rewrote `lib/farm.ts` with a category profile each: lending (supply/borrow/repay), DEX and
   yield (LP and rebalance), RWA (subscription and redemption), staking (validator choice),
   bridges (a route and an exit), derivatives (margin and a hedge), prediction markets, curators,
   insurers, chains. Each profile has its own qualifying action, its own exit note and four risk
   tags, and a multi-chain or category-specific extra step makes the plan 6 or 7 steps.
2. Added a model strip above the table: the formula in one line, the pool legend and the number of
   token-bearing protocols set aside.
3. Replaced the dot with a `C`/`F`/`G` badge that carries the pool's peer count, with a legend.
4. Replaced the implied-value bar with a range whisker: the P25-P75 span and a marker at the
   middle estimate, scaled to the board's widest range.
5. The model strip states the live/comparable split, and the tab already names both sets.

## QA round 2: five biggest weaknesses

1. **The detail screenshot cuts the peers table.** The working and the farm plan are both long,
   and the peers table starts around 730 px, so half of it is below the 900 px fold.
2. **Form labels are not associated with their controls.** `field()` made a `<label>` with no
   `for` and no wrapped control: a screen reader reads "Search" as plain text.
3. **The drawer takes no focus.** Opening a protocol leaves the keyboard on the row behind the
   dialog, and Escape is the only way back.
4. **The board's confidence column has no explanation.** A judge sees `56` beside `G` and cannot
   tell what lowers it.
5. **The filtered screenshot's chips are below the controls.** The active filters are what the
   third screenshot is about, but they sit under a full row of selects, easy to miss.

## QA round 2: fixes

1. Compacted the working and peer tables (11.5 px type, 4 px cell padding): the peers table now
   starts at 647 px and ends at 869 px, so all five peers are inside the 900 px screenshot.
2. `field()` now sets the label's `for` to the control's id (and each control has one).
3. Opening a detail focuses the drawer (`tabindex="-1"`), and closing restores focus to the board.
4. The confidence cell's title says what the score means, and the model strip explains that
   confidence falls with fallback level, thin samples, wide spread and missing fields.
5. The chips row moved above the controls, directly under the summary, so an active filter is the
   first thing the filtered screenshot shows.

## Blocker: the account has no entry left in token-radar-01

The first submit after the QA rounds was refused, and the competition's quota answer shows why:
`entries_made` 8, `entries_kept` 6, today's cap untouched (5 left), the hard limit 34 short, the
total's count withheld and `can_submit: false`, with the note "No entries are left for this
account in token-radar-01 (account reputation). The limit is not fixed for good: the site weighs
every account again from time to time... No step the account can take raises it."

So the entry is built, checked, committed and pushed, and the transcript bundle passes the
kit's check (14 pass, 0 fail), but make.fun will not take another entry from this account. Making
another account is a disqualification, so it is not an option. The entry stays ready in
`github.com/Elainaputri/token-launch-radar` at `a3052cb2b9448c3a81bdb715320ff1ea45534379` in case
the account's total is raised by a later weighing.

## QA round 3 (after the first submit was refused)

Found while reading the live tab: the search, category, chain and TVL controls stayed active
there but changed nothing, and the confidence control has no meaning for token-bearing rows.

Fixed: the live table now filters by the same search, category, chain and TVL; the confidence
control is disabled with a title saying it filters the pre-token board only; the live caption
says how many of the live protocols are shown. Audited with the same DOM pass
(`#tab=live&category=Lending`): no NaN or undefined text, no clipped element, no element past
the viewport, WCAG AA contrast.

Three tests were added to keep the next changes honest: the working shown for each row
multiplies out to its implied value, the dashboard source names no network address at all, and the
three screenshots are whole PNGs of 1440x900 within the byte cap.

## QA round 4: the review of the screenshots and the model

Six findings, fixed in priority order.

1. **Confidence was one number per pool.** It is now computed per protocol from the components
   the detail view lists: the pool's level, the sample size, the peer spread (IQR/median), the
   size of the seven-day change, a young or missing listing, a single chain, a small TVL and a
   missing category. The board now shows 40 distinct values (41 to 85) instead of a handful.
2. **The top of the board leaned on the whole-market pool.** The category families were widened
   (capital allocation, credit, trading, real assets, staking, rails, ai, services), so the pool
   mix is now 79 category / 99 family / 0 market; the top ten changed with it, which is the
   correct result of a better peer group, and is recorded in README.md. Peers are chosen by
   category or family first and TVL closeness after, and each peer says which pool it came from.
3. **A row may be a product of a token that exists.** A heuristic flag ("possible parent token")
   marks 13 rows whose name reads as a stable asset, begins with the chain it runs on, or contains
   a protocol whose token trades; it gives the reason, keeps the row for the watchlist's coverage,
   and takes 12 points of confidence.
4. **The board was not dense enough.** The summary, controls, model strip and rows were compacted
   and the protocol cell made one line: 20 full rows now show at 1440x900, with no clipped row.
5. **Small labels were cut.** The search placeholder is "Search", the filter chips show display
   labels ("Confidence: High 70+"), and the mean-confidence card reads "pools: 79 category · 99
   family · 0 global".
6. **Farm plans repeated the chain and were generic.** The chain is named once, in the first
   step, and each category has its own access step, qualifying activity and exit: RWA (KYC,
   minimum ticket, redemption window), Dexs (LP range, rebalance, impermanent loss), CDP
   (collateral ratio, mint/repay, depeg), Risk Curators (vault comparison, underlying market
   risk), and the rest. No URL and no points program is invented.

Verified after the fixes: 16 tests pass; the board audit is clean (no NaN or undefined text, no
clipped element, no element past the viewport, WCAG AA contrast); the dossier is 1,229,696 bytes
with its text uncut; the three screenshots are 1440x900 at 251/354/270 KB.
