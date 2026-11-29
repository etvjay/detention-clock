import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { render } from '@hyper-elements/react';
import { canonicalOf, loadCanonical } from '../src/load';
import { disputeWriter, DisputePage } from '../app/dispute/index';

const RAW_A = () => JSON.parse(readFileSync('fixtures/records/A.json', 'utf8'));

// Visible text of the page: tags become spaces, the entities the renderer writes are decoded.
const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

const htmlOf = async (view: ReturnType<typeof loadCanonical>) => (await disputeWriter(view)).content as string;

test('disputeWriter names the file dispute.html and returns a string', async () => {
  const out = await disputeWriter(loadCanonical('fixtures/records/A.json'));
  assert.equal(out.name, 'dispute.html');
  assert.equal(typeof out.content, 'string');
});

test('the page renders with no error diagnostics', async () => {
  const result = await render(createElement(DisputePage, { view: loadCanonical('fixtures/records/A.json') }));
  assert.deepEqual(
    result.diagnostics.filter((d) => d.severity === 'error'),
    [],
  );
});

test('fixture A: the hero contains the variance label', async () => {
  const text = plain(await htmlOf(loadCanonical('fixtures/records/A.json')));
  assert.ok(text.includes('+2 days, +$450.00'), 'variance label missing');
  assert.ok(text.includes('Billed $1,260.00 for 9 days. Computed $810.00 for 7 days.'));
});

test('fixture A: the ask states the difference with money()', async () => {
  const text = plain(await htmlOf(loadCanonical('fixtures/records/A.json')));
  assert.ok(
    text.includes('We dispute the difference of $450.00. Please confirm the conventions below, or issue a credit for that amount.'),
  );
});

test('fixture A: every limitation appears, in order', async () => {
  const view = loadCanonical('fixtures/records/A.json');
  const text = plain(await htmlOf(view));
  let at = -1;
  for (const limitation of view.limitations) {
    const i = text.indexOf(limitation);
    assert.ok(i >= 0, `missing: ${limitation}`);
    assert.ok(i > at, `out of order: ${limitation}`);
    at = i;
  }
});

test('fixture A: the variance figure is set in the variance colour', async () => {
  const html = await htmlOf(loadCanonical('fixtures/records/A.json'));
  assert.ok(html.includes('color:#ff5a1f'), 'hero not in variance colour');
});

test('no invoice: no variance label, no ask, the nothing-disputed sub-line', async () => {
  const raw = RAW_A();
  delete raw.invoice;
  const html = await htmlOf(canonicalOf(raw));
  const text = plain(html);
  assert.ok(text.includes('No invoice supplied. Nothing is disputed.'));
  assert.ok(!text.includes('+2 days'), 'variance label shown');
  assert.ok(!text.includes('+$450.00'), 'variance money shown');
  assert.ok(!text.includes('We dispute'), 'ask shown');
  assert.ok(!text.includes('Difference'), 'comparison table shown');
  assert.ok(!html.includes('color:#ff5a1f'), 'variance colour used without an invoice');
  assert.ok(text.includes('$810.00'), 'computed figure missing');
});

test('invoice in EUR: no money difference, the another-currency sub-line, no ask', async () => {
  const raw = RAW_A();
  raw.invoice = { billedDays: 9, billedAmount: 1260, currency: 'EUR' };
  const text = plain(await htmlOf(canonicalOf(raw)));
  assert.ok(text.includes('The invoice is in another currency, so no money difference is stated.'));
  assert.ok(!text.includes('+$450.00'), 'money difference stated');
  assert.ok(!text.includes('We dispute'), 'ask shown');
  assert.ok(!text.includes('€1,260.00'), 'billed amount in another currency shown');
  assert.ok(text.includes('not compared'), 'amount cells not marked');
});

test('billed below computed: no ask, the does-not-bill-more sentence', async () => {
  const raw = RAW_A();
  raw.invoice = { billedDays: 9, billedAmount: 500, currency: 'USD' };
  const text = plain(await htmlOf(canonicalOf(raw)));
  assert.ok(!text.includes('We dispute'), 'ask shown');
  assert.ok(text.includes('The invoice does not bill more than the computed claim. No dispute is raised.'));
});

test('rendering the same view twice gives identical html', async () => {
  const view = loadCanonical('fixtures/records/A.json');
  assert.equal(await htmlOf(view), await htmlOf(view));
  assert.equal(await htmlOf(loadCanonical('fixtures/records/A.json')), await htmlOf(loadCanonical('fixtures/records/A.json')));
});
