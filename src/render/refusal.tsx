import { Column, Heading, Page, Row, Section, Text, render, token } from '@hyper-elements/react';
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
const navy = token('colors.navy');
const onNavy = token('colors.onNavy');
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
    <Page theme={claimTheme} title="Claim refused" lang="en" width={720} style={{ color: ink, fontFamily: token('fonts.body'), backgroundColor: token('colors.paper') }}>
      <Section style={{ backgroundColor: navy, padding: 32, mobile: { padding: 20 } }}>
        <Column style={{ gap: 12 }}>
          <Heading level={1} style={{ fontSize: 15, color: onNavy }}>Claim refused</Heading>
          {container === null ? null : <Text style={{ color: token('colors.paper'), fontSize: 20 }}>{`Container ${container}`}</Text>}
          {carrier === null ? null : <Text style={{ color: onNavy, fontSize: 14 }}>{`Carrier: ${carrier}`}</Text>}
          <Text style={{ color: token('colors.paper'), fontSize: 64, fontWeight: 300, lineHeight: 1.05, mobile: { fontSize: 44 } }}>Refused</Text>
          <Text style={{ color: onNavy, fontSize: 14 }}>{`${count}. No charge is computed and no claim is written.`}</Text>
        </Column>
      </Section>
      <Section style={{ padding: 32, mobile: { padding: 20 } }}>
        <Column style={{ gap: 24 }}>
          <Row style={{ gap: 24 }}>
            <Column style={{ width: 128 }}>
              <Text style={{ color: muted, fontSize: 13 }}>Checks</Text>
            </Column>
            <Column style={{ flex: 1, gap: 0 }}>
              {refusals.map((refusal) => (
                <Column key={refusal.id} style={{ gap: 2, padding: [8, 0], border: { bottom: rowRule } }}>
                  <Text style={{ fontFamily: mono, fontSize: 13 }}>{refusal.id}</Text>
                  <Text style={{ fontSize: 13 }}>{refusal.message}</Text>
                </Column>
              ))}
            </Column>
          </Row>
          <Text style={{ color: muted, fontSize: 13 }}>Fix the record, then run the CLI again.</Text>
        </Column>
      </Section>
    </Page>
  );
}

/** The refusal page as HTML: one render of the view, no clock, no locale. */
export async function refusalHtml(view: RefusalView): Promise<string> {
  return (await render(<RefusalPage {...view} />)).html;
}
