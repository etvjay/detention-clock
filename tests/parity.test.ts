import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalOf } from '../src/load';
import { outputWriters, type OutputFile } from '../src/outputs';
import type { CanonicalView } from '../src/render/viewModel';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const recordsDir = join(root, 'fixtures/records');
const edgesDir = join(recordsDir, 'edges');

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };

/** Visible text of an HTML document: head, style, and script removed, tags stripped, entities decoded, whitespace collapsed. */
export function plainText(html: string): string {
  const stripped = html
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity]);
  return collapse(stripped);
}

/** Returns one entry per missing item. An empty list means every string output states the view. */
export function checkParity(view: CanonicalView, outputs: OutputFile[]): string[] {
  const missing: string[] = [];
  for (const output of outputs) {
    if (typeof output.content !== 'string') continue;
    const plain = plainText(output.content);
    const need = (label: string, what: string) => {
      if (!plain.includes(collapse(label))) missing.push(`${output.name}: ${what} "${label}"`);
    };
    need(view.computedLabel, 'computed charge');
    need(view.limitations[0], 'first limitation');
    if (view.invoice && view.invoice.varianceLabel !== null) need(view.invoice.varianceLabel, 'variance');
    if (output.name === 'claim.txt' && output.content !== view.text) {
      missing.push('claim.txt: content differs from view.text');
    }
  }
  return missing;
}

const recordPaths = [
  join(recordsDir, 'A.json'),
  ...readdirSync(edgesDir).filter((f) => f.endsWith('.json')).sort().map((f) => join(edgesDir, f)),
];
const load = (path: string): CanonicalView => canonicalOf(JSON.parse(readFileSync(path, 'utf8')));

test('fixture A and every edge: every registered writer states the view', async () => {
  for (const path of recordPaths) {
    const view = load(path);
    const outputs = await Promise.all(outputWriters.map((writer) => writer(view)));
    assert.deepEqual(checkParity(view, outputs), [], path);
  }
});

test('an output that omits the variance is reported as missing the variance', () => {
  const view = load(join(recordsDir, 'A.json'));
  assert.equal(view.invoice?.varianceLabel, '+2 days, +$450.00');
  const withoutVariance = view.text.replace(/^Variance:.*$/m, '');
  const missing = checkParity(view, [{ name: 'wrong.txt', content: withoutVariance }]);
  assert.ok(
    missing.some((item) => item.includes('variance') && item.includes('+2 days, +$450.00')),
    `expected the variance to be reported, got: ${JSON.stringify(missing)}`,
  );
});

test('an output that drops the first limitation is reported', () => {
  const view = load(join(recordsDir, 'A.json'));
  const missing = checkParity(view, [{ name: 'wrong.txt', content: view.text.replace(view.limitations[0], '') }]);
  assert.ok(missing.some((item) => item.includes('first limitation')), JSON.stringify(missing));
});

test('binary outputs are skipped', () => {
  const view = load(join(recordsDir, 'A.json'));
  assert.deepEqual(checkParity(view, [{ name: 'claim.pdf', content: new Uint8Array([37, 80, 68, 70]) }]), []);
});
