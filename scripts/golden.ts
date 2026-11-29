import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const recordsDir = join(root, 'fixtures/records');
const goldenDir = join(root, 'fixtures/golden');

export interface RunResult {
  exitCode: number;
  /** Files the CLI wrote, keyed by file name, in sorted order. A refused record writes only refusal.html. */
  files: Record<string, Buffer>;
}

export interface Golden {
  exitCode: number;
  outputs: Record<string, string>;
}

/** Runs the CLI on one record in a fresh child process, with the given TZ, and returns the written bytes. */
export function runRecord(recordPath: string, tz = 'UTC'): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'golden-'));
  try {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'src/cli.ts', resolve(root, recordPath), '--out', dir],
      { cwd: root, encoding: 'utf8', env: { ...process.env, TZ: tz } },
    );
    if (result.error) throw result.error;
    const files: Record<string, Buffer> = {};
    for (const name of readdirSync(dir).sort()) files[name] = readFileSync(join(dir, name));
    return { exitCode: result.status ?? -1, files };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Record paths, relative to the repo root: A, then each edge, then B. */
export function recordPaths(): string[] {
  const edges = readdirSync(join(recordsDir, 'edges'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => `fixtures/records/edges/${f}`);
  return ['fixtures/records/A.json', ...edges, 'fixtures/records/B.json'];
}

export function goldenFor(recordPath: string): Golden {
  const run = runRecord(recordPath);
  const outputs: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(run.files)) {
    outputs[name] = createHash('sha256').update(bytes).digest('hex');
  }
  return { exitCode: run.exitCode, outputs };
}

/** Canonical text: sorted keys, two-space JSON, trailing newline. */
export function serialize(golden: Golden): string {
  const outputs = Object.fromEntries(Object.keys(golden.outputs).sort().map((k) => [k, golden.outputs[k]]));
  return `${JSON.stringify({ exitCode: golden.exitCode, outputs }, null, 2)}\n`;
}

/** File name to canonical text, for every record. */
export function buildGoldens(): Map<string, string> {
  const map = new Map<string, string>();
  for (const path of recordPaths()) {
    map.set(`${basename(path, '.json')}.json`, serialize(goldenFor(path)));
  }
  return map;
}

export function writeGoldens(): number {
  const expected = buildGoldens();
  mkdirSync(goldenDir, { recursive: true });
  for (const f of readdirSync(goldenDir)) {
    if (f.endsWith('.json') && !expected.has(f)) rmSync(join(goldenDir, f));
  }
  for (const [file, text] of expected) writeFileSync(join(goldenDir, file), text);
  return expected.size;
}

/** Returns one line per mismatch, naming the record. An empty list means every golden matches. */
export function checkGoldens(): string[] {
  const expected = buildGoldens();
  const committed = existsSync(goldenDir) ? readdirSync(goldenDir).filter((f) => f.endsWith('.json')).sort() : [];
  const mismatches: string[] = [];

  for (const [file, text] of expected) {
    const name = basename(file, '.json');
    if (!committed.includes(file)) {
      mismatches.push(`${name}: missing file fixtures/golden/${file}`);
      continue;
    }
    const actual = readFileSync(join(goldenDir, file), 'utf8');
    if (actual === text) continue;
    let committedGolden: Golden;
    try {
      committedGolden = JSON.parse(actual) as Golden;
    } catch {
      mismatches.push(`${name}: fixtures/golden/${file} is not valid JSON`);
      continue;
    }
    const want = JSON.parse(text) as Golden;
    if (committedGolden.exitCode !== want.exitCode) {
      mismatches.push(`${name}: exitCode expected ${want.exitCode}, committed ${committedGolden.exitCode}`);
    }
    const outputs = committedGolden.outputs ?? {};
    for (const key of new Set([...Object.keys(want.outputs), ...Object.keys(outputs)]).values()) {
      if (!(key in outputs)) mismatches.push(`${name}: output ${key} missing from committed golden`);
      else if (!(key in want.outputs)) mismatches.push(`${name}: output ${key} is extra in committed golden`);
      else if (outputs[key] !== want.outputs[key]) mismatches.push(`${name}: output ${key} hash differs`);
    }
    if (mismatches.every((m) => !m.startsWith(`${name}:`))) {
      mismatches.push(`${name}: fixtures/golden/${file} formatting differs from canonical output`);
    }
  }

  for (const file of committed) {
    if (!expected.has(file)) mismatches.push(`extra file fixtures/golden/${file}`);
  }
  return mismatches;
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  if (process.argv.includes('--check')) {
    const mismatches = checkGoldens();
    if (mismatches.length > 0) {
      for (const m of mismatches) console.error(`MISMATCH ${m}`);
      console.error(`${mismatches.length} mismatch(es)`);
      process.exitCode = 1;
    } else {
      console.log('golden: all committed goldens match');
    }
  } else {
    console.log(`golden: wrote ${writeGoldens()} files to fixtures/golden`);
  }
}
