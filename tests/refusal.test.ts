import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { render } from '@hyper-elements/react';
import { refusalsFor } from '../src/guardrails/registry';
import { RefusalPage, refusalHtml, refusalViewOf } from '../src/render/refusal';

const recordUrl = (name: string) => new URL(`../fixtures/records/${name}`, import.meta.url);
const rawB = (): Record<string, unknown> => JSON.parse(readFileSync(recordUrl('B.json'), 'utf8'));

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

async function pageFor(raw: unknown): Promise<string> {
  return refusalHtml(refusalViewOf(raw, refusalsFor(raw)));
}

test('fixture B: the page names the refused state, the failing check and its reason', async () => {
  const text = stripped(await pageFor(rawB()));
  assert.ok(text.includes('Refused'), text);
  assert.ok(text.includes('1 check failed'), text);
  assert.ok(text.includes('start-timestamp-missing'), text);
  assert.ok(text.includes('availableAt is required when startConvention is availability'), text);
});

test('a record with two failing checks lists both, in the order the guardrails give', async () => {
  const raw = rawB();
  raw.container = 'TESU12345'; // six digits: container-number-shape
  const refusals = refusalsFor(raw);
  assert.equal(refusals.length, 2);
  const text = stripped(await pageFor(raw));
  assert.ok(text.includes('2 checks failed'), text);
  let from = 0;
  for (const refusal of refusals) {
    const at = text.indexOf(refusal.id, from);
    assert.ok(at >= 0, `missing or out of order: ${refusal.id}`);
    from = at + refusal.id.length;
  }
});

test('the page shows the container and carrier that the record gives', async () => {
  const raw = rawB();
  const text = stripped(await pageFor(raw));
  assert.ok(text.includes(`Container ${raw.container}`), text);
  assert.ok(text.includes(`Carrier: ${raw.carrier}`), text);
});

test('an unreadable record gets a page that names record-json and shows no container', async () => {
  const view = refusalViewOf(undefined, [{ id: 'record-json', message: 'bad.json is not readable JSON' }]);
  const text = stripped(await refusalHtml(view));
  assert.ok(text.includes('record-json'), text);
  assert.ok(text.includes('bad.json is not readable JSON'), text);
  assert.equal(text.includes('Container'), false, text);
});

test('the refused page states no money and no computed charge', async () => {
  const text = stripped(await pageFor(rawB()));
  assert.doesNotMatch(text, /\$\d/);
  assert.equal(text.includes('Computed charge'), false, text);
});

test('render reports no error diagnostics, and the same view gives identical html', async () => {
  const raw = rawB();
  const view = refusalViewOf(raw, refusalsFor(raw));
  const { diagnostics } = await render(createElement(RefusalPage, view));
  assert.deepEqual(diagnostics.filter((d) => d.severity === 'error'), []);
  assert.equal(await refusalHtml(view), await refusalHtml(view));
});
