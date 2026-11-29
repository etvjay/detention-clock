import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeCharge } from '../src/engine/clock';
import type { DetentionRecord } from '../src/model/DetentionRecord';

const load = (path: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${path}`, import.meta.url), 'utf8')) as DetentionRecord;

// Expected values are worked by hand from each source's stated rules, not copied from this code's output.

test('oracle, Mirage example, split basis: working free time, calendar charges, 7 days, $800.00', () => {
  const c = computeCharge(load('oracles/mirage-split.json'));
  assert.equal(c.firstCountingDay, '2026-10-02');
  assert.equal(c.lastFreeDay, '2026-10-07');
  assert.equal(c.chargeableDays, 7);
  assert.equal(c.computedCents, 80000);
  assert.deepEqual(c.chargeDays.map((d) => d.date), [
    '2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14',
  ]);
});

test('oracle, Mirage example, all calendar: 9 days, $1,100.00', () => {
  const c = computeCharge(load('oracles/mirage-calendar.json'));
  assert.equal(c.firstCountingDay, '2026-10-02');
  assert.equal(c.lastFreeDay, '2026-10-05');
  assert.equal(c.chargeableDays, 9);
  assert.equal(c.computedCents, 110000);
});


