// SDK pre-flight: checks that the pinned @hyper-elements/react behaves as the spec assumes.
import * as HE from '@hyper-elements/react';
import { createHash } from 'node:crypto';

const exported = ['defineTheme', 'token', 'defineElement', 'prop', 'validate', 'render', 'outline', 'Email', 'Page', 'Section', 'Row', 'Column', 'Heading', 'Text', 'Span', 'Table', 'TableRow', 'TableCell', 'Divider', 'List', 'ListItem', 'Link', 'ElementsError'] as const;
const kinds = Object.fromEntries(exported.map((n) => [n, typeof (HE as Record<string, unknown>)[n]]));

const theme = HE.defineTheme({
  colors: { primary: '#111827', muted: '#71717a' },
  fonts: { body: 'Arial, sans-serif' },
});

function Sample() {
  return (
    <HE.Page theme={theme}>
      <HE.Section>
        <HE.Column style={{ gap: 12, padding: 24 }}>
          <HE.Heading level={1}>Detention record</HE.Heading>
          <HE.Text style={{ color: HE.token('colors.muted') }}>Container MSCU1234567</HE.Text>
        </HE.Column>
      </HE.Section>
    </HE.Page>
  );
}

const broken = (
  <HE.Page>
    <HE.Section>
      <HE.Heading level={9 as unknown as 1}>Broken</HE.Heading>
    </HE.Section>
  </HE.Page>
);

const { html } = await HE.render(<Sample />);
const digest = createHash('sha256').update(html).digest('hex');
const okResult = HE.validate(<Sample />);
const brokenResult = HE.validate(broken);
let renderError: unknown = null;
try {
  await HE.render(broken);
} catch (e) {
  const err = e as HE.ElementsError;
  renderError = { name: err.name, isElementsError: err instanceof HE.ElementsError, codes: err.diagnostics?.map((d) => d.code) };
}

console.log(JSON.stringify({
  kinds,
  digest,
  bytes: html.length,
  validOk: okResult.valid,
  okCodes: okResult.diagnostics.map((d) => `${d.severity}:${d.code}`),
  brokenValid: brokenResult.valid,
  brokenCodes: brokenResult.diagnostics.map((d) => `${d.severity}:${d.code}`),
  brokenRenderThrew: renderError,
}, null, 1));
