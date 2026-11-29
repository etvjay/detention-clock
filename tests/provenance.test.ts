import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import * as HE from '@hyper-elements/react';
import { ProvenanceChip } from '../src/render/provenance';

const chip = () =>
  createElement(
    HE.Page,
    null,
    createElement(
      HE.Section,
      null,
      createElement(HE.Column, null, createElement(ProvenanceChip, { text: '1. Mon Dec 9 | tier 1 | $90.00' })),
    ),
  );

test('ProvenanceChip is valid inside a Column of a Page', () => {
  const result = HE.validate(chip());
  assert.deepEqual(
    result.diagnostics.filter((d) => d.severity === 'error'),
    [],
  );
});

test('ProvenanceChip renders its provenance text', async () => {
  const { html } = await HE.render(chip());
  assert.ok(html.includes('1. Mon Dec 9 | tier 1 | $90.00'));
});
