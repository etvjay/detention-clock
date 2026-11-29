import { Column, Heading, List, ListItem, Page, Row, Table, TableCell, TableRow, Text, render, token } from '@hyper-elements/react';
import type { OutputWriter } from '../outputs';
import { ProvenanceChip } from './provenance';
import { claimTheme } from './theme';
import type { CanonicalView } from './viewModel';

const muted = token('colors.muted');
const ink = token('colors.ink');
const rule = token('colors.rule');
const ground = token('colors.ground');
const variance = token('colors.variance');
const mono = token('fonts.mono');

const rowRule = { width: 1, style: 'solid', color: rule } as const;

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

  return (
    <Page
      theme={claimTheme}
      title={view.title}
      lang="en"
      width={680}
      style={{ color: ink, fontFamily: token('fonts.body'), backgroundColor: token('colors.paper') }}
    >
      <Column style={{ padding: 32, gap: 24 }}>
        <Column style={{ gap: 4 }}>
          <Heading level={1} style={{ fontSize: 22 }}>{view.title}</Heading>
          <Text>{view.container}</Text>
          <Text>{view.carrier}</Text>
          <Text style={{ color: muted, fontSize: 13 }}>{`${view.startLabel} to ${view.returnLabel}`}</Text>
        </Column>

        <Column style={{ gap: 4 }}>
          <Text style={{ color: muted, fontSize: 12, textAlign: 'right' }}>Computed charge</Text>
          <Text style={{ fontFamily: mono, fontSize: 44, fontWeight: 700, lineHeight: 1.1, textAlign: 'right' }}>
            {view.computedLabel}
          </Text>
          <Text style={{ fontSize: 14, textAlign: 'right' }}>{`${view.chargeableDays} charged days after free time`}</Text>
        </Column>

        {view.invoice === null ? (
          <Text style={{ color: muted, fontSize: 14 }}>No invoice supplied; no variance computed.</Text>
        ) : (
          <Column style={{ gap: 4 }}>
            <Text style={{ color: muted, fontSize: 12, textAlign: 'right' }}>Invoice</Text>
            <Text style={{ fontFamily: mono, fontSize: 20, textAlign: 'right' }}>{view.invoice.billedLabel}</Text>
            <Text style={{ fontSize: 14, textAlign: 'right' }}>{`${view.invoice.billedDays} billed days`}</Text>
            {view.invoice.varianceLabel === null ? (
              <Text style={{ color: muted, fontSize: 14, textAlign: 'right' }}>
                No money variance is computed: the invoice currency differs from the record's currency. See Limitations.
              </Text>
            ) : (
              <>
                <Text style={{ color: muted, fontSize: 12, textAlign: 'right' }}>Variance, billed minus computed</Text>
                <Text style={{ fontFamily: mono, fontSize: 20, color: variance, textAlign: 'right' }}>
                  {view.invoice.varianceLabel}
                </Text>
              </>
            )}
          </Column>
        )}

        <Column style={{ gap: 8 }}>
          <Text style={{ color: muted, fontSize: 12 }}>Conventions</Text>
          <Table style={{ width: '100%', cellPadding: [6, 0], rowBorder: rowRule }}>
            {conventions.map(([label, value]) => (
              <TableRow key={label}>
                <TableCell style={{ width: 150, color: muted, fontSize: 13 }}>{label}</TableCell>
                <TableCell style={{ fontSize: 13 }}>{value}</TableCell>
              </TableRow>
            ))}
          </Table>
        </Column>

        <Column style={{ gap: 8 }}>
          <Text style={{ color: muted, fontSize: 12 }}>Day ledger</Text>
          <Column style={{ gap: 0 }}>
            <Row stackOnMobile={false} style={{ gap: 12, padding: [6, 0], backgroundColor: ground, border: { bottom: rowRule } }}>
              <Column style={{ width: 36 }}><Text style={{ color: muted, fontSize: 12 }}>No.</Text></Column>
              <Column style={{ width: 110 }}><Text style={{ color: muted, fontSize: 12 }}>Date</Text></Column>
              <Column style={{ width: 56 }}><Text style={{ color: muted, fontSize: 12 }}>Tier</Text></Column>
              <Column style={{ flex: 1 }}><Text style={{ color: muted, fontSize: 12, textAlign: 'right' }}>Amount</Text></Column>
            </Row>
            {view.chargedDays.length === 0 ? (
              <Text style={{ fontSize: 13, padding: [6, 0] }}>No charged days after free time.</Text>
            ) : (
              view.chargedDays.map((day) => (
                <Column key={day.date} style={{ gap: 2, padding: [6, 0], border: { bottom: rowRule } }}>
                  <Row stackOnMobile={false} style={{ gap: 12, alignItems: 'center' }}>
                    <Column style={{ width: 36 }}><Text style={{ fontSize: 13 }}>{String(day.ordinal)}</Text></Column>
                    <Column style={{ width: 110 }}><Text style={{ fontSize: 13 }}>{day.label}</Text></Column>
                    <Column style={{ width: 56 }}><Text style={{ fontSize: 13 }}>{String(day.tierNumber)}</Text></Column>
                    <Column style={{ flex: 1 }}><Text style={{ fontFamily: mono, fontSize: 13, textAlign: 'right' }}>{day.amount}</Text></Column>
                  </Row>
                  <ProvenanceChip text={day.provenance} />
                </Column>
              ))
            )}
          </Column>
        </Column>

        <Column style={{ gap: 8 }}>
          <Text style={{ color: muted, fontSize: 12 }}>Limitations</Text>
          <List type="bullet" style={{ fontSize: 13, gap: 6 }}>
            {view.limitations.map((limitation, i) => (
              <ListItem key={i}>{limitation}</ListItem>
            ))}
          </List>
        </Column>
      </Column>
    </Page>
  );
}

/** The worksheet as an HTML page: one render of the view, no clock, no locale. */
export const worksheetWriter: OutputWriter = async (view) => ({
  name: 'worksheet.html',
  content: (await render(<Worksheet view={view} />)).html,
});
