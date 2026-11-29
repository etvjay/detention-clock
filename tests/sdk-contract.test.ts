import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import * as HE from '@hyper-elements/react';

// A heading level the SDK rejects: validate() reports it, render() throws.
const broken = () =>
  createElement(HE.Page, null, createElement(HE.Section, null, createElement(HE.Heading, { level: 9 as unknown as 1 }, 'Broken')));

test('validate() reports an error for a bad prop and does not throw', () => {
  const result = HE.validate(broken());
  assert.equal(result.valid, false);
  assert.ok(result.diagnostics.some((d) => d.code === 'prop/invalid' && d.severity === 'error'));
});

test('render() rejects the same design with an ElementsError', async () => {
  await assert.rejects(HE.render(broken()), (err: unknown) => err instanceof HE.ElementsError);
});

test('the SDK exports the names the build uses', () => {
  for (const name of ['defineTheme', 'token', 'defineElement', 'prop', 'validate', 'render', 'outline', 'Email', 'Page', 'Section', 'Row', 'Column', 'Heading', 'Text', 'Span', 'Table', 'TableRow', 'TableCell', 'Divider', 'List', 'ListItem', 'Link']) {
    assert.notEqual((HE as Record<string, unknown>)[name], undefined, name);
  }
});
