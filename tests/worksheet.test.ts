import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { render } from '@hyper-elements/react';
import { canonicalOf } from '../src/load';
import { Worksheet, worksheetWriter } from '../src/render/worksheet';
import { ProvenanceChip } from '../src/render/provenance';

const recordUrl = (name: string) => new URL(`../fixtures/records/${name}`, import.meta.url);
const rawA = (): Record<string, unknown> => JSON.parse(readFileSync(recordUrl('A.json'), 'utf8'));

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };

/** The plain text a reader sees: head, style and script dropped, tags become spaces, entities decoded. */
function stripped(html: string): string {
  return html
    .replace(/<head\b[\s\S]*?<\/head>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&lt;|&gt;|&quot;|&#x27;|&#39;/g, (entity) => ENTITIES[entity])
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

test('worksheetWriter writes worksheet.html with string content, and render reports no error diagnostics', async () => {
  const view = canonicalOf(rawA());
  const file = await worksheetWriter(view);
  assert.equal(file.name, 'worksheet.html');
  assert.equal(typeof file.content, 'string');
  const { diagnostics } = await render(createElement(Worksheet, { view }));
  assert.deepEqual(diagnostics.filter((d) => d.severity === 'error'), []);
});

test('the hero states the computed charge once, right after its label', async () => {
  const view = canonicalOf(rawA());
  assert.equal(view.computedLabel, '$810.00');
  const text = stripped((await worksheetWriter(view)).content as string);
  assert.equal(count(text, view.computedLabel), 1);
  assert.ok(text.includes(`Computed charge ${view.computedLabel}`), text);
});

test('each charged day is one ledger row, found once by its provenance string', async () => {
  const view = canonicalOf(rawA());
  assert.equal(view.chargedDays.length, 7);
  const html = (await worksheetWriter(view)).content as string;
  for (const day of view.chargedDays) {
    assert.equal(count(html, day.provenance), 1, day.provenance);
  }
});

test('fixture A: the invoice variance label appears', async () => {
  const view = canonicalOf(rawA());
  assert.equal(view.invoice?.varianceLabel, '+2 days, +$450.00');
  const text = stripped((await worksheetWriter(view)).content as string);
  assert.ok(text.includes(view.invoice!.varianceLabel!), text);
});

test('without an invoice: no variance label, and the no-invoice line appears', async () => {
  const variance = canonicalOf(rawA()).invoice!.varianceLabel!;
  const raw = rawA();
  delete raw.invoice;
  const text = stripped((await worksheetWriter(canonicalOf(raw))).content as string);
  assert.equal(text.includes(variance), false);
  assert.ok(text.includes('No invoice supplied; no variance computed.'), text);
});

test('invoice in EUR: no money variance label, and the currency limitation appears', async () => {
  const variance = canonicalOf(rawA()).invoice!.varianceLabel!;
  const raw = rawA();
  (raw.invoice as Record<string, unknown>).currency = 'EUR';
  const view = canonicalOf(raw);
  assert.equal(view.invoice?.varianceLabel, null);
  const text = stripped((await worksheetWriter(view)).content as string);
  assert.equal(text.includes(variance), false);
  assert.ok(text.includes('No money variance is computed'), text);
  assert.ok(text.includes("Invoice currency EUR differs from the record's USD, so no money variance is computed."), text);
});

test('every limitation appears, in order', async () => {
  const view = canonicalOf(rawA());
  assert.equal(view.limitations.length, 4);
  const text = stripped((await worksheetWriter(view)).content as string);
  let from = 0;
  for (const limitation of view.limitations) {
    const at = text.indexOf(limitation, from);
    assert.ok(at >= 0, `missing or out of order: ${limitation}`);
    from = at + limitation.length;
  }
});

test('rendering the same view twice gives identical html', async () => {
  const view = canonicalOf(rawA());
  const first = (await worksheetWriter(view)).content;
  const second = (await worksheetWriter(view)).content;
  assert.equal(first, second);
});

type ElementLike = { type: unknown; props: { children?: unknown; text?: unknown } };

/** Every element of one type in a React element tree, in document order. */
function elementsOfType(node: unknown, type: unknown): ElementLike[] {
  if (Array.isArray(node)) return node.flatMap((child) => elementsOfType(child, type));
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ElementLike;
  return [...(element.type === type ? [element] : []), ...elementsOfType(element.props.children, type)];
}

test('each charged day is a ProvenanceChip element, in document order', () => {
  const view = canonicalOf(rawA());
  const chips = elementsOfType(Worksheet({ view }), ProvenanceChip);
  assert.deepEqual(chips.map((chip) => chip.props.text), view.chargedDays.map((day) => day.provenance));
});

test('the source imports nothing from src/engine or src/model at runtime', () => {
  const source = readFileSync(new URL('../src/render/worksheet.tsx', import.meta.url), 'utf8');
  const imports = [...source.matchAll(/^import\s+([^;]*?)\s+from\s+['"]([^'"]+)['"]/gm)];
  assert.ok(imports.length > 0);
  const runtime = imports.filter((m) => !/^type\s/.test(m[1])).map((m) => m[2]);
  assert.deepEqual(runtime.filter((path) => /(^|\/)(engine|model)(\/|$)/.test(path)), []);
});
