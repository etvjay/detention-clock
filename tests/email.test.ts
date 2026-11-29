import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emailWriter, renderEmail, previewTextFor } from '../src/render/email';
import { canonicalOf, loadCanonical } from '../src/load';
import type { CanonicalView } from '../src/render/viewModel';

/** Decodes the entities Hyper Elements writes, so text comparisons read the words. */
const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const rawA = () => JSON.parse(readFileSync('fixtures/records/A.json', 'utf8'));
const view = loadCanonical('fixtures/records/A.json');

const noInvoice = (): CanonicalView => {
  const raw = rawA();
  delete raw.invoice;
  return canonicalOf(raw);
};

const otherCurrency = (): CanonicalView => {
  const raw = rawA();
  raw.invoice.currency = 'EUR';
  return canonicalOf(raw);
};

const htmlOf = async (v: CanonicalView) => decode((await emailWriter(v)).content as string);

test('emailWriter names the file carrier-email.html', async () => {
  const file = await emailWriter(view);
  assert.equal(file.name, 'carrier-email.html');
  assert.equal(typeof file.content, 'string');
});

test('the email renders with no error diagnostics', async () => {
  const result = await renderEmail(view);
  assert.deepEqual(
    result.diagnostics.filter((d) => d.severity === 'error'),
    [],
  );
});

test('the email states the container, the charged days and the computed label', async () => {
  const html = await htmlOf(view);
  assert.ok(html.includes(`Detention claim for ${view.container}`));
  assert.ok(html.includes(`We computed ${view.chargeableDays} charged days, ${view.computedLabel}, under the conventions below.`));
  assert.equal(view.chargeableDays, 7);
  assert.ok(html.includes('$810.00'));
});

test('the email states the variance label when the invoice is present', async () => {
  assert.ok(view.invoice && view.invoice.varianceLabel !== null);
  const html = await htmlOf(view);
  assert.ok(html.includes(`Your invoice bills ${view.invoice.billedDays} days, ${view.invoice.billedLabel}.`));
  assert.ok(html.includes(`Difference: ${view.invoice.varianceLabel}.`));
  assert.ok(html.includes('+2 days, +$450.00'));
});

test('the email has no variance wording when the invoice is absent', async () => {
  const v = noInvoice();
  assert.equal(v.invoice, null);
  const html = await htmlOf(v);
  assert.doesNotMatch(html, /Difference|variance|Your invoice/i);
});

test('a currency mismatch states that no money difference is stated', async () => {
  const v = otherCurrency();
  assert.ok(v.invoice);
  assert.equal(v.invoice.varianceLabel, null);
  const html = await htmlOf(v);
  assert.ok(html.includes('The currencies differ, so no money difference is stated.'));
  assert.doesNotMatch(html, /Difference:/);
});

test('the hero figure is labelled as the computed charge', async () => {
  const text = (await htmlOf(view)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text, /Computed charge \$810\.00/);
});

test('the email carries the ask sentence exactly', async () => {
  const html = await htmlOf(view);
  assert.ok(html.includes('Please confirm these conventions, or tell us which convention you applied.'));
});

test('every limitation appears, in order', async () => {
  const html = await htmlOf(view);
  assert.equal(view.limitations.length, 4);
  let at = -1;
  for (const limitation of view.limitations) {
    const i = html.indexOf(limitation);
    assert.ok(i > at, `limitation missing or out of order: ${limitation.slice(0, 40)}`);
    at = i;
  }
});

test('the preview text is written and is one line summarizing the claim', async () => {
  const preview = previewTextFor(view);
  assert.equal(preview.includes('\n'), false);
  assert.ok(preview.includes(view.computedLabel));
  const html = await htmlOf(view);
  assert.ok(html.includes(preview));
});

test('rendering the same view twice gives identical html', async () => {
  const a = await emailWriter(view);
  const b = await emailWriter(view);
  assert.equal(a.content, b.content);
});

test('the email has no images or external resources', async () => {
  const html = await htmlOf(view);
  assert.doesNotMatch(html, /<img|<link|<script|url\(/i);
  assert.doesNotMatch(html, /src="https?:/i);
});
