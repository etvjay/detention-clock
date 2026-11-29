import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guardrails, refusalsFor } from '../src/guardrails/registry';

type Raw = Record<string, unknown>;
const base = (): Raw => JSON.parse(readFileSync(new URL('../fixtures/records/A.json', import.meta.url), 'utf8'));
const without = (...keys: string[]): Raw => {
  const r = base();
  for (const k of keys) delete r[k];
  return r;
};
const patched = (patch: Raw): Raw => ({ ...base(), ...patch });
const ids = (raw: unknown): string[] => refusalsFor(raw).map((r) => r.id);

test('the registry holds the eight guardrails, in order', () => {
  assert.deepEqual(guardrails.map((g) => g.id), [
    'start-timestamp-missing',
    'timestamps-malformed-or-out-of-order',
    'tier-caps-invalid',
    'holidays-missing-for-working-basis',
    'timezone-missing-or-invalid',
    'day-counts-invalid',
    'convention-undeclared',
    'container-number-shape',
  ]);
});

test('fixture A passes every guardrail', () => {
  assert.deepEqual(refusalsFor(base()), []);
});

test('a record that is not a JSON object is refused', () => {
  assert.deepEqual(ids('oops'), ['convention-undeclared']);
});

test('start-timestamp-missing: refuses an availability start with no availableAt', () => {
  assert.deepEqual(ids(without('availableAt')), ['start-timestamp-missing']);
});

test('start-timestamp-missing: passes when availableAt is given', () => {
  assert.equal(ids(base()).includes('start-timestamp-missing'), false);
});

test('timestamps: refuses an availability time after the return', () => {
  assert.ok(ids(patched({ availableAt: '2026-12-18T08:00' })).includes('timestamps-malformed-or-out-of-order'));
});

test('timestamps: refuses a return time that is not YYYY-MM-DDTHH:mm', () => {
  assert.ok(ids(patched({ returnedAt: '2026-12-17 16:00' })).includes('timestamps-malformed-or-out-of-order'));
});

test('timestamps: passes an ordered, well-formed set', () => {
  assert.equal(ids(base()).includes('timestamps-malformed-or-out-of-order'), false);
});

test('tier-caps: refuses caps that do not strictly increase', () => {
  const tiers = [{ upTo: 5, rate: 90 }, { upTo: 5, rate: 150 }, { upTo: null, rate: 180 }];
  assert.ok(ids(patched({ tiers })).includes('tier-caps-invalid'));
});

test('tier-caps: refuses an open tier that is not last', () => {
  const tiers = [{ upTo: null, rate: 90 }, { upTo: null, rate: 180 }];
  assert.ok(ids(patched({ tiers })).includes('tier-caps-invalid'));
});

test('tier-caps: refuses a rate of zero', () => {
  const tiers = [{ upTo: 5, rate: 0 }, { upTo: null, rate: 180 }];
  assert.ok(ids(patched({ tiers })).includes('tier-caps-invalid'));
});

test('tier-caps: refuses a last tier that has a cap', () => {
  assert.ok(ids(patched({ tiers: [{ upTo: 5, rate: 90 }] })).includes('tier-caps-invalid'));
});

test('tier-caps: passes the fixture tiers', () => {
  assert.equal(ids(base()).includes('tier-caps-invalid'), false);
});

test('holidays: refuses a working basis with no holidays field', () => {
  assert.ok(ids(without('holidays')).includes('holidays-missing-for-working-basis'));
});

test('holidays: passes an empty list for a working basis', () => {
  assert.equal(ids(patched({ holidays: [] })).includes('holidays-missing-for-working-basis'), false);
});

test('holidays: passes no holidays field when both bases are calendar', () => {
  const r = without('holidays');
  r.freeBasis = 'calendar';
  r.chargeBasis = 'calendar';
  assert.equal(ids(r).includes('holidays-missing-for-working-basis'), false);
});

test('timezone: refuses a missing timezone', () => {
  assert.ok(ids(without('timezone')).includes('timezone-missing-or-invalid'));
});

test('timezone: refuses a zone that is not IANA', () => {
  assert.ok(ids(patched({ timezone: 'Mars/Olympus' })).includes('timezone-missing-or-invalid'));
});

test('timezone: passes a valid IANA zone', () => {
  assert.equal(ids(base()).includes('timezone-missing-or-invalid'), false);
});

test('day-counts: refuses negative free days', () => {
  assert.ok(ids(patched({ freeDays: -1 })).includes('day-counts-invalid'));
});

test('day-counts: refuses fractional free days', () => {
  assert.ok(ids(patched({ freeDays: 2.5 })).includes('day-counts-invalid'));
});

test('day-counts: refuses an invoice with no billedDays', () => {
  assert.ok(ids(patched({ invoice: { billedAmount: 1260, currency: 'USD' } })).includes('day-counts-invalid'));
});

test('day-counts: refuses negative billed days', () => {
  assert.ok(ids(patched({ invoice: { billedDays: -3, billedAmount: 1260, currency: 'USD' } })).includes('day-counts-invalid'));
});

test('day-counts: passes fixture A', () => {
  assert.equal(ids(base()).includes('day-counts-invalid'), false);
});

test('convention-undeclared: refuses a missing startDay', () => {
  assert.ok(ids(without('startDay')).includes('convention-undeclared'));
});

test('convention-undeclared: refuses an unknown returnDay', () => {
  assert.ok(ids(patched({ returnDay: 'maybe' })).includes('convention-undeclared'));
});

test('convention-undeclared: refuses a currency that is not an ISO 4217 code', () => {
  assert.ok(ids(patched({ currency: 'dollars' })).includes('convention-undeclared'));
});

test('convention-undeclared: refuses an invoice with no currency', () => {
  assert.ok(ids(patched({ invoice: { billedDays: 9, billedAmount: 1260 } })).includes('convention-undeclared'));
});

test('convention-undeclared: passes fixture A', () => {
  assert.equal(ids(base()).includes('convention-undeclared'), false);
});

test('container-number-shape: refuses six digits', () => {
  assert.ok(ids(patched({ container: 'TESU123456' })).includes('container-number-shape'));
});

test('container-number-shape: refuses lowercase letters', () => {
  assert.ok(ids(patched({ container: 'tesu1234567' })).includes('container-number-shape'));
});

test('container-number-shape: passes fixture A', () => {
  assert.equal(ids(base()).includes('container-number-shape'), false);
});
