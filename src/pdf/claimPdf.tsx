import { Column, Divider, Document, Heading, PageFooter, PageNumber, Row, Table, TableCell, TableRow, Text, token } from '@hyper-elements/react';
import { renderPdf } from '@hyper-elements/react/pdf';
import type { OutputWriter } from '../outputs';
import type { CanonicalView } from '../render/viewModel';
import { claimTheme } from '../render/theme';

type ChargedDay = CanonicalView['chargedDays'][number];

/**
 * Charged days per page. Page 1 also holds the summary and conventions, so it takes fewer. The SDK cuts what does not fit
 * on a page, so these leave room: a holiday list or carrier name that wraps onto more lines uses some of it.
 */
const FIRST_PAGE_DAYS = 16;
const NEXT_PAGE_DAYS = 26;

/** The charged days split into page shares: the first page's, then one share for each page after it. */
function dayPages(days: ChargedDay[]): ChargedDay[][] {
  const pages = [days.slice(0, FIRST_PAGE_DAYS)];
  for (let i = FIRST_PAGE_DAYS; i < days.length; i += NEXT_PAGE_DAYS) pages.push(days.slice(i, i + NEXT_PAGE_DAYS));
  return pages;
}

/**
 * The claim as a US Letter document. Every number and label comes from the canonical view; this file formats layout only.
 * The hero figure is the computed charge; the variance is the only accent colour. Long claims run over more pages, each
 * with the day columns, and the limitations close the last page.
 */
export function ClaimDocument({ view }: { view: CanonicalView }) {
  const muted = token('colors.muted');
  const ink = token('colors.ink');
  const rule = token('colors.rule');
  const variance = token('colors.accentInk');
  const navy = token('colors.navy');
  const inv = view.invoice;
  const line = { width: 1, style: 'solid' as const, color: rule };
  const [firstDays = [], ...laterDays] = dayPages(view.chargedDays);

  const dayTable = (days: ChargedDay[]) => (
    <Table style={{ width: '100%', cellPadding: [4, 6], rowBorder: line }}>
      <TableRow header>
        <TableCell>#</TableCell>
        <TableCell>Date</TableCell>
        <TableCell>Tier</TableCell>
        <TableCell style={{ textAlign: 'right' }}>Amount</TableCell>
      </TableRow>
      {days.map((day) => (
        <TableRow key={day.date}>
          <TableCell>{String(day.ordinal)}</TableCell>
          <TableCell>{day.label}</TableCell>
          <TableCell>{String(day.tierNumber)}</TableCell>
          <TableCell style={{ textAlign: 'right' }}>{day.amount}</TableCell>
        </TableRow>
      ))}
    </Table>
  );

  const limitations = [
    <Heading key="heading" level={3} style={{ fontSize: 12 }}>
      Limitations
    </Heading>,
    <Column key="list" style={{ gap: 4 }}>
      {view.limitations.map((limitation, i) => (
        <Text key={i}>{`${i + 1}. ${limitation}`}</Text>
      ))}
    </Column>,
  ];

  return (
    <Document size="Letter" theme={claimTheme} title={view.title} lang="en" style={{ color: ink, fontSize: 10, lineHeight: 1.4 }}>
      <Document.Page>
        <Column style={{ gap: 14 }}>
          <Heading level={1} style={{ fontSize: 20, color: navy }}>
            {view.title}
          </Heading>
          <Text style={{ color: muted }}>{`Container ${view.container}`}</Text>
          <Text style={{ color: muted }}>{`Carrier: ${view.carrier}`}</Text>

          <Row style={{ gap: 24, alignItems: 'end', padding: [12, 0] }}>
            <Column style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: muted }}>Computed charge</Text>
              <Text>{`Charged days: ${view.chargeableDays}`}</Text>
            </Column>
            <Column style={{ width: 240 }}>
              <Text style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.1, textAlign: 'right', color: navy }}>{view.computedLabel}</Text>
            </Column>
          </Row>
          <Divider style={{ borderTop: line }} />

          {inv === null ? (
            <Text style={{ color: muted }}>Invoice: none supplied; no variance computed.</Text>
          ) : (
            <Column style={{ gap: 4 }}>
              <Text>{`Invoice claim: ${inv.billedDays} days, ${inv.billedLabel}`}</Text>
              {inv.varianceLabel === null ? (
                <Text style={{ color: muted }}>Invoice variance: not computed (currency differs; see Limitations).</Text>
              ) : (
                <Text style={{ color: variance, fontWeight: 700 }}>{`Variance: ${inv.varianceLabel} (billed minus computed)`}</Text>
              )}
            </Column>
          )}

          <Heading level={3} style={{ fontSize: 12 }}>
            Conventions
          </Heading>
          <Column style={{ gap: 3 }}>
            <Text>{`Start: ${view.startLabel}`}</Text>
            <Text>{`Return: ${view.returnLabel}`}</Text>
            <Text>{`Free time: ${view.freeLabel}`}</Text>
            <Text>{`Charge basis: ${view.chargeBasisLabel}`}</Text>
            <Text>{`Holidays: ${view.holidaysLabel}`}</Text>
          </Column>

          <Heading level={3} style={{ fontSize: 12 }}>
            Charged days
          </Heading>
          {dayTable(firstDays)}
          {laterDays.length === 0 ? limitations : null}
        </Column>
      </Document.Page>
      {laterDays.map((days, i) => (
        <Document.Page key={i}>
          <Column style={{ gap: 14 }}>
            <Heading level={3} style={{ fontSize: 12 }}>
              Charged days, continued
            </Heading>
            {dayTable(days)}
            {i === laterDays.length - 1 ? limitations : null}
          </Column>
        </Document.Page>
      ))}
      <PageFooter>
        <Text style={{ fontSize: 8, color: muted, textAlign: 'right' }}>
          Page <PageNumber /> of <PageNumber total />
        </Text>
      </PageFooter>
    </Document>
  );
}

/** The claim as PDF bytes. The file name is fixed; renderPdf gives a fixed creation date unless one is passed. */
export const pdfWriter: OutputWriter = async (view) => {
  const { pdf } = await renderPdf(<ClaimDocument view={view} />);
  return { name: 'claim.pdf', content: pdf };
};
