import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const cli = (args: string[], env: Record<string, string> = {}) =>
  spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
const freshDir = () => mkdtempSync(join(tmpdir(), 'detention-clock-'));

test('fixture A: exit 0 and a claim that states $810.00', () => {
  const out = freshDir();
  const r = cli(['fixtures/records/A.json', '--out', out]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(readFileSync(join(out, 'claim.txt'), 'utf8'), /^Computed charge: \$810\.00$/m);
});

test('fixture B: exit 1, one named refusal, a refusal page, and no claim files', () => {
  const out = freshDir();
  const r = cli(['fixtures/records/B.json', '--out', out]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^REFUSED \[start-timestamp-missing\] availableAt is required when startConvention is availability$/m);
  assert.deepEqual(readdirSync(out), ['refusal.html']);
  assert.match(readFileSync(join(out, 'refusal.html'), 'utf8'), /start-timestamp-missing/);
});

test('an unreadable record: exit 1, a refusal page that names record-json, and no claim files', () => {
  const out = freshDir();
  const bad = join(freshDir(), 'bad.json');
  writeFileSync(bad, '{ not json');
  const r = cli([bad, '--out', out]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.deepEqual(readdirSync(out), ['refusal.html']);
  assert.match(readFileSync(join(out, 'refusal.html'), 'utf8'), /record-json/);
});

test('the refusal page gives the same bytes in two time zones', () => {
  const utc = freshDir();
  const kiritimati = freshDir();
  assert.equal(cli(['fixtures/records/B.json', '--out', utc], { TZ: 'UTC' }).status, 1);
  assert.equal(cli(['fixtures/records/B.json', '--out', kiritimati], { TZ: 'Pacific/Kiritimati' }).status, 1);
  assert.equal(readFileSync(join(utc, 'refusal.html'), 'utf8'), readFileSync(join(kiritimati, 'refusal.html'), 'utf8'));
});

test('the same record gives the same bytes in two time zones', () => {
  const utc = freshDir();
  const kiritimati = freshDir();
  assert.equal(cli(['fixtures/records/A.json', '--out', utc], { TZ: 'UTC' }).status, 0);
  assert.equal(cli(['fixtures/records/A.json', '--out', kiritimati], { TZ: 'Pacific/Kiritimati' }).status, 0);
  assert.equal(readFileSync(join(utc, 'claim.txt'), 'utf8'), readFileSync(join(kiritimati, 'claim.txt'), 'utf8'));
});
