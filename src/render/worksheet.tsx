import { Column, Heading, List, ListItem, Page, Row, Section, Text, render, token } from '@hyper-elements/react';
import type { OutputWriter } from '../outputs';
import { ProvenanceChip } from './provenance';
import { claimTheme } from './theme';
import type { CanonicalView } from './viewModel';

const muted = token('colors.muted');
const ink = token('colors.ink');
const rule = token('colors.rule');
const navy = token('colors.navy');
const onNavy = token('colors.onNavy');
const band = token('colors.band');
const accent = token('colors.accent');
const mono = token('fonts.mono');
const bandMuted = token('colors.mutedOnBand');

const rowRule = { width: 1, style: 'solid', color: rule } as const;
const bandRule = { width: 1, style: 'solid', color: token('colors.bandRule') } as const;

/** A section label in the left gutter, with its content to the right. The row stacks on phones. */
function Gutter({ label, labelColor = muted, children }: { label: string; labelColor?: typeof muted | typeof bandMuted; children: React.ReactNode }) {
  return (
    <Row style={{ gap: 24 }}>
      <Column style={{ width: 128 }}>
        <Text style={{ color: labelColor, fontSize: 13 }}>{label}</Text>
      </Column>
      <Column style={{ flex: 1, gap: 8 }}>{children}</Column>
    </Row>
  );
}

/** The internal worksheet: the claim checked line by line. Reads the canonical view only. */
export function Worksheet({ view }: { view: CanonicalView }) {
  const conventions: Array<[string, string]> = [
    ['Start', view.startLabel],
    ['Return', view.returnLabel],
    ['Free time', view.freeLabel],
    ['Charged on', view.chargeBasisLabel],
    ['Holidays', view.holidaysLabel],
    ['Currency', view.currency],
  ];
  const inv = view.invoice;

  return (
    <Page theme={claimTheme} title={view.title} lang="en" width={720} style={{ color: ink, fontFamily: token('fonts.body'), backgroundColor: token('colors.paper') }}>
      <Section style={{ backgroundColor: navy, padding: 32, mobile: { padding: 20 } }}>
        <Column style={{ gap: 32 }}>
          <Column style={{ gap: 4 }}>
            <Heading level={1} style={{ fontSize: 15, color: onNavy }}>{view.title}</Heading>
            <Text style={{ color: token('colors.paper'), fontSize: 20 }}>{view.container}</Text>
            <Text style={{ color: onNavy, fontSize: 14 }}>{view.carrier}</Text>
            <Text style={{ color: onNavy, fontSize: 13 }}>{`${view.startLabel} to ${view.returnLabel}`}</Text>
          </Column>

          <Column style={{ gap: 4 }}>
            <Text style={{ color: onNavy, fontSize: 13 }}>Computed charge</Text>
            <Text style={{ color: token('colors.paper'), fontSize: 64, fontWeight: 300, lineHeight: 1.05, mobile: { fontSize: 44 } }}>{view.computedLabel}</Text>
            <Text style={{ color: onNavy, fontSize: 14 }}>{`${view.chargeableDays} charged days after free time`}</Text>
          </Column>

          {inv === null ? (
            <Text style={{ color: onNavy, fontSize: 14 }}>No invoice supplied; no variance computed.</Text>
          ) : (
            <Row style={{ gap: 32 }}>
              <Column style={{ gap: 2 }}>
                <Text style={{ color: onNavy, fontSize: 13 }}>Invoice</Text>
                <Text style={{ color: token('colors.paper'), fontFamily: mono, fontSize: 22 }}>{inv.billedLabel}</Text>
                <Text style={{ color: onNavy, fontSize: 13 }}>{`${inv.billedDays} billed days`}</Text>
              </Column>
              {inv.varianceLabel === null ? (
                <Column style={{ gap: 2, flex: 1 }}>
                  <Text style={{ color: onNavy, fontSize: 14 }}>
                    No money variance is computed: the invoice currency differs from the record's currency. See Limitations.
                  </Text>
                </Column>
              ) : (
                <Column style={{ gap: 2 }}>
                  <Text style={{ color: onNavy, fontSize: 13 }}>Variance, billed minus computed</Text>
                  <Text style={{ color: accent, fontFamily: mono, fontSize: 22 }}>{inv.varianceLabel}</Text>
                </Column>
              )}
            </Row>
          )}
        </Column>
      </Section>

      <Section style={{ padding: 32, mobile: { padding: 20 } }}>
        <Gutter label="Conventions">
          <Column style={{ gap: 0 }}>
            {conventions.map(([label, value]) => (
              <Row key={label} style={{ gap: 16, padding: [8, 0], border: { bottom: rowRule } }}>
                <Column style={{ width: 110 }}><Text style={{ color: muted, fontSize: 13 }}>{label}</Text></Column>
                <Column style={{ flex: 1 }}><Text style={{ fontSize: 13 }}>{value}</Text></Column>
              </Row>
            ))}
          </Column>
        </Gutter>
      </Section>

      <Section style={{ backgroundColor: band, padding: 32, mobile: { padding: 20 } }}>
        <Gutter label="Day ledger" labelColor={bandMuted}>
          <Column style={{ gap: 0 }}>
            <Row stackOnMobile={false} style={{ gap: 12, padding: [6, 0], border: { bottom: bandRule } }}>
              <Column style={{ width: 28 }}><Text style={{ color: bandMuted, fontSize: 12 }}>No.</Text></Column>
              <Column style={{ width: 96 }}><Text style={{ color: bandMuted, fontSize: 12 }}>Date</Text></Column>
              <Column style={{ width: 40 }}><Text style={{ color: bandMuted, fontSize: 12 }}>Tier</Text></Column>
              <Column style={{ flex: 1 }}><Text style={{ color: bandMuted, fontSize: 12, textAlign: 'right' }}>Amount</Text></Column>
            </Row>
            {view.chargedDays.length === 0 ? (
              <Text style={{ fontSize: 13, padding: [8, 0] }}>No charged days after free time.</Text>
            ) : (
              view.chargedDays.map((day) => (
                <Column key={day.date} style={{ gap: 2, padding: [8, 0], border: { bottom: bandRule } }}>
                  <Row stackOnMobile={false} style={{ gap: 12, alignItems: 'center' }}>
                    <Column style={{ width: 28 }}><Text style={{ fontSize: 13 }}>{String(day.ordinal)}</Text></Column>
                    <Column style={{ width: 96 }}><Text style={{ fontSize: 13 }}>{day.label}</Text></Column>
                    <Column style={{ width: 40 }}><Text style={{ fontSize: 13 }}>{String(day.tierNumber)}</Text></Column>
                    <Column style={{ flex: 1 }}><Text style={{ fontFamily: mono, fontSize: 13, textAlign: 'right' }}>{day.amount}</Text></Column>
                  </Row>
                  <ProvenanceChip text={day.provenance} />
                </Column>
              ))
            )}
          </Column>
        </Gutter>
      </Section>

      <Section style={{ padding: 32, mobile: { padding: 20 } }}>
        <Gutter label="Limitations">
          <List type="bullet" style={{ fontSize: 13, gap: 6 }}>
            {view.limitations.map((limitation, i) => (
              <ListItem key={i}>{limitation}</ListItem>
            ))}
          </List>
        </Gutter>
      </Section>
    </Page>
  );
}

/** The worksheet as an HTML page: one render of the view, no clock, no locale. */
export const worksheetWriter: OutputWriter = async (view) => ({
  name: 'worksheet.html',
  content: (await render(<Worksheet view={view} />)).html,
});
