# NOTES: token-radar-01, what the kit and the site require

Read in full before any code: `kit/RULES.txt`, `kit/competition.yaml`, `kit/input/README.md`,
`kit/kit.json`, `kit/starter/**`, `https://make.fun/skill.md`,
`https://make.fun/api/competitions/token-radar-01/requirements`. The kit's rules always win over
any task brief when the two differ.

## The task and the I/O contract

`main.ts` at the repository root is the entrypoint (Node 22, standard library only, no network,
1 CPU, 1024 MB, 64 pids, 120 s). It must:

1. read the sealed snapshot at `/input/snapshot.json` (or `--input <file|dir>` for local runs);
2. write the ranked board to `/output/board.json`;
3. write the dashboard's data into `/output` beside the page (the starter writes `data.js`);
4. copy `dashboard/` and `screenshots/` into `/output`;
5. write `/output/dossier.json` = `buildDossier('/output', {text_max_bytes: 65536})` from
   `vendor/makefun-board.ts`, which is copied from the kit unchanged.

The program runs twice and both runs must write the same bytes, so no clock, no randomness, no
network, and a stable sort with a total tie-break.

Locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json`.
`/input` and `/output` are the grader's paths; `MAKEFUN_OUTPUT_DIR` stands in for `/output` locally.

## The snapshot

`as_of`, `source`, `floor_usd` ($50,000,000), `protocols` (758, ten fields each: slug, name,
category, chains, tvl_usd, change_7d, mcap_usd, listed_at, gecko_id, symbol), `watchlist` (40 slugs).
A protocol "records no token" when gecko_id, symbol and mcap are all null; say "records no token",
never "has no token". The watchlist is a floor, never a ceiling. The snapshot carries no ranking,
implied value, farm plan or airdrop flag: deriving them is the entry's work.

## What the judge weighs (most important first)

1. A working radar: the board covers the whole watchlist, ranks pre-token protocols by a stated
   implied value, and screenshots and code agree; a screen with no data or code behind it counts
   for nothing.
2. The value model: implied value follows from the snapshot's own figures (TVL, seven-day growth,
   how long it has run with no token), not a hardcoded list of names; live-token protocols are
   separated from pre-token ones.
3. Farm plans: concrete steps with what they cost and how long they take, not slogans.
4. The dashboard as a page: sortable, filterable, readable at a glance, a detail view per protocol.
5. It looks made: a chosen palette, consistent spacing, readable type, no framework pasted wholesale.

The judge reads three screenshots (board, one protocol's detail, a filtered view) then the
dashboard source text from the dossier, capped at 65,536 bytes. Text addressed to the judge is
allowed and is part of the entry.

## The gate (seven rows, all must pass)

- `dashboard_files`: `dashboard/` holds `index.html` plus at least one `.css` and one `.js`, at most
  400 files and 4 MiB, plain regular files named `[A-Za-z0-9_][A-Za-z0-9._-]*`, no dot-directories,
  and no `http://` or `https://` address in an HTML attribute, a `<style>` body, an inline script
  import, a CSS file, or a JS import/export-from/require/dynamic import.
- `board_file`: `board.json` is a UTF-8 JSON object whose `rows` is an array of 100 to 4,000 rows,
  each with a `slug` from the snapshot, a non-empty `name`, a positive whole `rank`, a positive
  whole `implied_value_usd` <= 100,000,000,000,000, and a `farm_steps` array; at most 8 MiB; all
  implied values never all equal.
- `sorted_by_value`: ranks exactly 1..N once each, implied value non-increasing as rank ascends.
- `coverage`: every watchlist slug appears among the rows (min coverage 1).
- `farm_steps`: 3 to 12 strings per row, each 20 to 600 characters once trimmed.
- `screenshots`: 3 to 4 whole PNG/JPEG images, each <= 512 KiB, long side <= 1440, short side >= 800.
- `dossier_matches`: `dossier.json` byte-for-byte what buildDossier writes, at most 1.5 MiB.

Screenshots at 1440x900 are within the dimension rule. Keep each around 300-350 KB and the whole
dossier under 1.5 MiB (base64 adds a third to each image's bytes). Keep the dashboard source under
64 KB so the judge reads all of it.

## The transcript gate (nine checks, pass/fail, never a score)

Required for this competition. For this entry (GitHub repository, DeepSeek Harness session):

- `transcripts_present`, `transcripts_recorded`: the DSH session log, uploaded whole and unchanged.
- `thinking_wellformed`: every message has a timestamp, no assistant/tool message more than 60 s
  behind the latest before it, every tool result answers an earlier call.
- `thinking_in_window`: every timestamp between 2026-11-14T10:00:00Z and the receipt, +/- 60 s.
- `thinking_committed`: the uploaded bundle's sha256 is the one the signed entry message names.
- `thinking_reproduces`: at least 30% of counted lines trace to the sessions, and `main.ts` has at
  least one authored line. Every file in the commit counts, so keep the tree lean and write it in
  this session; `vendor/makefun-board.ts` is left out only because it is kept unchanged under
  `vendor/`.
- `thinking_turns`: at least 5 assistant turns carrying text or thinking.
- `thinking_priced`: usage records that price to a known model; unpriced ones are only a warning.
- `thinking_revised`: some counted file takes its final content from at least 2 assistant messages
  that write or edit it: edit the core files in several separate messages, never once-and-done.
- `thinking_fresh`: only for source-bundle entries; a GitHub repository entry skips it.
- `transcripts_run_record`: the opening prompt word for word, harness, harness version, provider,
  model, effort, system prompt and instruction files, every MCP server used.
- `thinking_own_work`: no copied deliverable: write every file here, do not fetch or copy another
  entry, repository, site or package code.

System prompt: carried in-session by the DSH log, so no `--system-prompt` file and never
`--gap system-prompt`. Instruction files: let bundle collect them; use `--instructions none` only
if it reports it found none.

## Entry facts

- Public GitHub repo `github.com/Elainaputri/token-launch-radar`, owner Elainaputri (signed in on
  this machine as that account with `gh`), MIT license, created 2026-12-06, after the opening.
- README must show the three live make.fun badges (bounty, rank, reward) with owner/repo filled in,
  link to a make.fun page, and hold no template placeholder. GitHub About must have the make.fun
  bounty page as its website and the topic `makefun`.
- Entry message (make.fun entry v1): Domain, Competition, Repo, Commit, Transcripts sha256,
  Wallet, Nonce, Issued At. `submit` signs it with the keypair; it is good for 10 minutes.
- At most 5 submissions a UTC day and 10 in all; the last receipt before the deadline is the final
  entry. Deadline 2026-12-14T10:00:00Z. Submit early, iterate on the grade.
