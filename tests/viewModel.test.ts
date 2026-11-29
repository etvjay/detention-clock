import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeCharge } from '../src/engine/clock';
import { toCanonical } from '../src/render/viewModel';
import type { DetentionRecord } from '../src/model/DetentionRecord';

const load = (path: string): DetentionRecord =>
  JSON.parse(readFileSync(new URL(`../fixtures/${path}`, import.meta.url), 'utf8'));
const view = (record: DetentionRecord) => toCanonical(record, computeCharge(record));

test('fixture A: computed charge, charged days and variance lines', () => {
  const { text } = view(load('records/A.json'));
  assert.match(text, /^Computed charge: \$810\.00$/m);
  assert.match(text, /^Charged days: 7$/m);
  assert.match(text, /^Variance: \+2 days, \+\$450\.00 \(billed minus computed\)$/m);
});

test('the text ends with one newline and has no carriage returns', () => {
  const { text } = view(load('records/A.json'));
  assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'));
  assert.ok(!text.includes('\r'));
});

test('the same record gives the same text on every call', () => {
  assert.equal(view(load('records/A.json')).text, view(load('records/A.json')).text);
});

test('every charged day carries its date, ordinal, tier and amount', () => {
  const { chargedDays } = view(load('records/A.json'));
  assert.equal(chargedDays.length, 7);
  assert.equal(chargedDays[0].label, 'Tue Dec 8');
  assert.equal(chargedDays[0].amount, '$90.00');
  assert.equal(chargedDays[6].amount, '$180.00');
});

test('each charged day gives its place in the charge and the charged days its tier covers', () => {
  const { chargedDays, chargeableDays } = view(load('records/A.json'));
  assert.equal(chargedDays[0].provenance, `Charged day 1 of ${chargeableDays}. Tier 1 covers charged days 1 to 5.`);
  assert.equal(chargedDays[5].provenance, `Charged day 6 of ${chargeableDays}. Tier 2 covers charged days 6 and later.`);
});

test('the text lists each charged day with its date, tier and amount', () => {
  const { text } = view(load('records/A.json'));
  assert.match(text, /^  1\. Tue Dec 8 \| tier 1 \| \$90\.00$/m);
  assert.match(text, /^  7\. Thu Dec 17 \| tier 2 \| \$180\.00$/m);
});

test('with no invoice, the text says no variance is computed', () => {
  const r = load('records/A.json');
  delete r.invoice;
  assert.match(view(r).text, /^Invoice: none supplied; no variance computed\.$/m);
});

test('an invoice in another currency gives no money variance and a named limitation', () => {
  const r = load('records/A.json');
  r.invoice = { billedDays: 9, billedAmount: 1260, currency: 'EUR' };
  const { text } = view(r);
  assert.doesNotMatch(text, /^Variance:/m);
  assert.match(text, /Invoice currency EUR differs from the record's USD/);
});

test('the combined-window limitation is stated verbatim and comes first', () => {
  const { limitations } = view(load('records/A.json'));
  assert.equal(
    limitations[0],
    "Combined per-diem window: one allowance covers terminal and equipment time. Carriers that bill demurrage and detention separately may compute a different number. We compute one window, and we refuse a record that doesn't declare its own conventions.",
  );
});
