// Token Radar: the entrypoint (Node 22, standard library only, no network).
//
// It reads the sealed snapshot, ranks every pre-token protocol the radar covers, writes
// board.json and the dashboard's data beside the page, copies the page and the screenshots
// into /output, and writes the dossier the judge reads with the vendored make.fun library.
//
//   node main.ts --input /input --output /output
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json
//
// The output is a pure function of the snapshot: no clock, no randomness, every sort ends in a slug.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSnapshot } from './lib/model.ts';
import { boardIssue, buildRadar, dataScript, headline } from './lib/radar.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The gate's caps: the text cap shapes the dossier, the rest only refuse. */
const TEXT_MAX_BYTES = 65_536;
const DOSSIER_GATE_BYTES = 1_572_864; // 1.5 MiB
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const LONG_SIDE = 1440;
const SHORT_SIDE = 800;

/** --name <value> or --name=<value> from the arguments, else the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

function die(message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(1);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// ---------------------------------------------------------------- the board

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, data } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) die(`the model wrote a board the gate refuses: ${issue}`);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(data));

// ---------------------------------------------------------------- the page and the images

/** Copy one directory's regular files into `to`, skipping dot names; returns the names copied. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) die(`missing directory ${from}`);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    if (!IMAGE_NAME.test(name)) die(`${from}/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashboardFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
if (!dashboardFiles.includes('index.html')) die('dashboard/index.html is missing');
if (!dashboardFiles.some((f) => f.endsWith('.css'))) die('dashboard/ has no .css file');
if (!dashboardFiles.some((f) => f.endsWith('.js'))) die('dashboard/ has no .js file');
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.length > SCREENSHOT_CAPS.max) die(`screenshots/ holds ${shots.length}: hand in 3 or 4, the board, a detail view and a filtered view`);

/** The pixel size of a PNG or JPEG, read from its own header; null when it is neither. */
function imageSize(bytes: Buffer): { width: number; height: number; kind: 'png' | 'jpeg' } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), kind: 'png' };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) { at++; continue; }
      const marker = bytes[at + 1]!;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; continue; }
      const length = bytes.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5), kind: 'jpeg' };
      }
      at += 2 + length;
    }
  }
  return null;
}

for (const name of shots) {
  const bytes = readFileSync(join(out, 'screenshots', name));
  if (bytes.length > SCREENSHOT_CAPS.max_bytes) die(`screenshots/${name} is ${bytes.length} bytes, over ${SCREENSHOT_CAPS.max_bytes}`);
  const size = imageSize(bytes);
  if (size === null) die(`screenshots/${name} is neither a whole PNG nor a JPEG`);
  const long = Math.max(size.width, size.height);
  const short = Math.min(size.width, size.height);
  if (long > LONG_SIDE || short < SHORT_SIDE) die(`screenshots/${name} is ${size.width}x${size.height}: the long side must be at most ${LONG_SIDE} and the short side at least ${SHORT_SIDE}`);
}

// ---------------------------------------------------------------- the dossier

const dossier = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS });
if (dossier.length > DOSSIER_GATE_BYTES) die(`the dossier is ${dossier.length} bytes, over the gate's ${DOSSIER_GATE_BYTES}`);
writeFileSync(join(out, 'dossier.json'), dossier);

process.stdout.write(
  `token radar: ${headline(data)}\n` +
    `token radar: ${snapshot.protocols.length} protocols in the snapshot, ${data.live.length} with a token kept as comparables, global median multiple ${data.summary.global_median.toFixed(3)}\n` +
    `token radar: pools: ${data.summary.pools.category} category, ${data.summary.pools.family} family, ${data.summary.pools.global} global; mean confidence ${data.summary.mean_confidence}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashboardFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')} (${dossier.length} bytes)\n`,
);
