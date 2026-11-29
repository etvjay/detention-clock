import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeCharge } from '../src/engine/clock';
import type { DetentionRecord } from '../src/model/DetentionRecord';

const load = (path: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${path}`, import.meta.url), 'utf8')) as DetentionRecord;

test('fixture A: 4 free working days, 7 charged days, $810.00', () => {
  const c = computeCharge(load('records/A.json'));
  assert.equal(c.firstCountingDay, '2026-12-02');
  assert.equal(c.lastFreeDay, '2026-12-07');
  assert.equal(c.freeDaysConsumed, 4);
  assert.equal(c.chargeableDays, 7);
  assert.equal(c.computedCents, 81000);
});

test('fixture A: charged days skip the holiday and the weekend', () => {
  const c = computeCharge(load('records/A.json'));
  assert.deepEqual(c.chargeDays.map((d) => d.date), [
    '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17',
  ]);
});

test('tier caps are inclusive: days 1 to 5 at the first rate, the rest at the open rate', () => {
  const c = computeCharge(load('records/A.json'));
  assert.deepEqual(c.chargeDays.map((d) => d.tier), [0, 0, 0, 0, 0, 1, 1]);
});

const edges: Array<[string, string, number, number]> = [
  ['records/edges/cap-6.json', 'cap 6 keeps day 6 at the first rate', 7, 72000],
  ['records/edges/zero-free.json', 'zero free days charge from the first counting day', 11, 153000],
  ['records/edges/return-excluded.json', 'an excluded return day is not counted', 6, 63000],
  ['records/edges/no-holiday.json', 'an empty holiday list counts Dec 9', 8, 99000],
  ['records/edges/returned-in-free-time.json', 'a return inside free time charges nothing', 0, 0],
];

for (const [path, name, days, cents] of edges) {
  test(`edge: ${name}`, () => {
    const c = computeCharge(load(path));
    assert.equal(c.chargeableDays, days);
    assert.equal(c.computedCents, cents);
  });
}
