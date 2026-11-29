import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plaintextWriter } from '../src/render/plaintext';
import { loadCanonical } from '../src/load';

const view = loadCanonical('fixtures/records/A.json');

test('plaintextWriter names the file claim.txt', async () => {
  const file = await plaintextWriter(view);
  assert.equal(file.name, 'claim.txt');
});

test('plaintext content is strictly equal to view.text', async () => {
  const file = await plaintextWriter(view);
  assert.ok(file.content === view.text);
});

test('plaintext uses LF line endings only', async () => {
  const file = await plaintextWriter(view);
  assert.equal((file.content as string).includes('\r'), false);
});

test('plaintext ends with exactly one newline', async () => {
  const content = (await plaintextWriter(view)).content as string;
  assert.ok(content.endsWith('\n'));
  assert.equal(content.endsWith('\n\n'), false);
});
