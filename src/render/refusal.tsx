import { Column, Heading, Page, Row, Text, render, token } from '@hyper-elements/react';
import { claimTheme } from './theme';

/** What the refusal page says: the container and carrier as the record gives them (null when it gives none), and each failing check. */
export interface RefusalView {
  container: string | null;
  carrier: string | null;
  refusals: ReadonlyArray<{ id: string; message: string }>;
}

const muted = token('colors.muted');
const ink = token('colors.ink');
const rule = token('colors.rule');
const mono = token('fonts.mono');
const rowRule = { width: 1, style: 'solid', color: rule } as const;

/** The view of a raw record and its refusals. Reads the record's own fields only: no clock, no defaults. */
export function refusalViewOf(raw: unknown, refusals: ReadonlyArray<{ id: string; message: string }>): RefusalView {
  const record = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    container: typeof record.container === 'string' ? record.container : null,
    carrier: typeof record.carrier === 'string' ? record.carrier : null,
    refusals,
  };
}

/** The refused record as a page: the state, the record's identity, and each failing check with its reason. Reads the view only. */
export function RefusalPage({ container, carrier, refusals }: RefusalView) {
  const count = refusals.length === 1 ? '1 check failed' : `${refusals.length} checks failed`;
  return (
    <Page
      theme={claimTheme}
      title="Claim refused"
      lang="en"
      width={680}
      style={{ color: ink, fontFamily: token('fonts.body'), backgroundColor: token('colors.paper') }}
    >
      <Column style={{ padding: 32, gap: 24 }}>
        <Column style={{ gap: 4 }}>
          <Heading level={1} style={{ fontSize: 22 }}>Claim refused</Heading>
          {container === null ? null : <Text>{`Container ${container}`}</Text>}
          {carrier === null ? null : <Text>{`Carrier: ${carrier}`}</Text>}
        </Column>

        <Column style={{ gap: 4 }}>
          <Text style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.1 }}>Refused</Text>
          <Text style={{ color: muted, fontSize: 14 }}>{`${count}. No charge is computed and no claim is written.`}</Text>
        </Column>

        <Column style={{ gap: 8 }}>
          <Text style={{ color: muted, fontSize: 12 }}>Checks</Text>
          <Column style={{ gap: 0 }}>
            {refusals.map((refusal) => (
              <Row key={refusal.id} style={{ gap: 12, padding: [8, 0], border: { bottom: rowRule } }}>
                <Column style={{ width: 230 }}>
                  <Text style={{ fontFamily: mono, fontSize: 13 }}>{refusal.id}</Text>
                </Column>
                <Column style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13 }}>{refusal.message}</Text>
                </Column>
              </Row>
            ))}
          </Column>
        </Column>

        <Text style={{ color: muted, fontSize: 13 }}>Fix the record, then run the CLI again.</Text>
      </Column>
    </Page>
  );
}

/** The refusal page as HTML: one render of the view, no clock, no locale. */
export async function refusalHtml(view: RefusalView): Promise<string> {
  return (await render(<RefusalPage {...view} />)).html;
}
