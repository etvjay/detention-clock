import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCanonical } from '../src/load';

test('loadCanonical returns the computed view of a computable record', () => {
  const view = loadCanonical('fixtures/records/A.json');
  assert.equal(view.chargeableDays, 7);
  assert.equal(view.computedLabel, '$810.00');
});

test('loadCanonical throws the named refusal for a refused record', () => {
  assert.throws(() => loadCanonical('fixtures/records/B.json'), /\[start-timestamp-missing\]/);
});
