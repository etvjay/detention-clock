import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runRecord } from '../scripts/golden';

const A = 'fixtures/records/A.json';

test('two TZ=UTC runs of fixture A produce the same files, byte for byte', () => {
  const first = runRecord(A, 'UTC');
  const second = runRecord(A, 'UTC');
  assert.equal(first.exitCode, 0);
  assert.ok(Object.keys(first.files).length > 0, 'the run wrote no files');
  assert.deepEqual(Object.keys(second.files), Object.keys(first.files));
  for (const name of Object.keys(first.files)) {
    assert.ok(first.files[name].equals(second.files[name]), `${name} differs between two UTC runs`);
  }
});

test('TZ=Pacific/Kiritimati produces the same bytes as TZ=UTC', () => {
  const utc = runRecord(A, 'UTC');
  const kiritimati = runRecord(A, 'Pacific/Kiritimati');
  assert.equal(kiritimati.exitCode, 0);
  assert.deepEqual(Object.keys(kiritimati.files), Object.keys(utc.files));
  for (const name of Object.keys(utc.files)) {
    assert.ok(utc.files[name].equals(kiritimati.files[name]), `${name} differs between UTC and Pacific/Kiritimati`);
  }
});
