import { Column, Heading, List, ListItem, Page, Row, Section, Text, render, token } from '@hyper-elements/react';
import { claimTheme } from '../../src/render/theme';
import { money, type CanonicalView } from '../../src/render/viewModel';
import type { OutputWriter } from '../../src/outputs';

const NOT_COMPARED = 'not compared';

const signedDays = (days: number) => (days > 0 ? `+${days}` : `${days}`);
const signedMoney = (cents: number, currency: string) => (cents > 0 ? `+${money(cents, currency)}` : money(cents, currency));

function Convention({ name, value }: { name: string; value: string }) {
  return (
    <Row style={{ gap: 16 }}>
      <Column style={{ width: 160 }}>
        <Text style={{ color: token('colors.muted') }}>{name}</Text>
      </Column>
      <Column>
        <Text>{value}</Text>
      </Column>
    </Row>
  );
}

/** One label over one figure. The figure is right-aligned, and moves to the left on phones. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Column style={{ gap: 2 }}>
      <Text style={{ color: token('colors.muted'), fontSize: 13 }}>{label}</Text>
      <Text style={{ fontFamily: token('fonts.mono'), fontSize: 18, textAlign: 'right', mobile: { textAlign: 'left' } }}>{value}</Text>
    </Column>
  );
}

/** One measure: computed, billed and the difference. The Row stacks on phones, so no figure wraps mid-number. */
function Measure({ name, computed, billed, difference }: { name: string; computed: string; billed: string; difference: string }) {
  return (
    <Row style={{ gap: 24 }}>
      <Column style={{ width: 96 }}>
        <Text style={{ fontWeight: 700 }}>{name}</Text>
      </Column>
      <Figure label="Computed" value={computed} />
      <Figure label="Billed" value={billed} />
      <Figure label="Difference" value={difference} />
    </Row>
  );
}

/** The one-page dispute notice for the carrier's billing team. Every figure comes from the view. */
export function DisputePage({ view }: { view: CanonicalView }) {
  const inv = view.invoice;
  const cents = inv?.varianceCents ?? null;
  const days = inv?.varianceDays ?? null;
  const compared = inv !== null && cents !== null;

  const heroFigure = inv !== null && inv.varianceLabel !== null ? inv.varianceLabel : view.computedLabel;
  const heroSub =
    inv === null
      ? 'No invoice supplied. Nothing is disputed.'
      : inv.varianceLabel === null
        ? 'The invoice is in another currency, so no money difference is stated.'
        : `Billed ${inv.billedLabel} for ${inv.billedDays} days. Computed ${view.computedLabel} for ${view.chargeableDays} days.`;
  const heroColor = inv !== null && inv.varianceLabel !== null ? token('colors.variance') : token('colors.ink');

  return (
    <Page theme={claimTheme} title={`Dispute notice, ${view.container}`} lang="en" width={720} style={{ color: token('colors.ink'), fontFamily: token('fonts.body') }}>
      <Section style={{ padding: 32, mobile: { padding: 20 } }}>
        <Column style={{ gap: 40 }}>
          <Column style={{ gap: 8, textAlign: 'right' }}>
            <Text style={{ color: token('colors.muted'), fontSize: 14 }}>{`Dispute notice. Container ${view.container}. Carrier ${view.carrier}.`}</Text>
            <Heading level={1} style={{ fontSize: 56, lineHeight: 1.1, fontFamily: token('fonts.mono'), color: heroColor, mobile: { fontSize: 36 } }}>
              {heroFigure}
            </Heading>
            <Text style={{ color: token('colors.muted') }}>{heroSub}</Text>
          </Column>

          {inv !== null && (
            <Column style={{ gap: 16 }}>
              <Heading level={2} style={{ fontSize: 18 }}>Computed and billed</Heading>
              <Measure
                name="Days"
                computed={`${view.chargeableDays}`}
                billed={`${inv.billedDays}`}
                difference={days === null ? NOT_COMPARED : signedDays(days)}
              />
              <Measure
                name="Amount"
                computed={compared ? view.computedLabel : NOT_COMPARED}
                billed={compared ? inv.billedLabel : NOT_COMPARED}
                difference={cents === null ? NOT_COMPARED : signedMoney(cents, view.currency)}
              />
            </Column>
          )}

          {inv !== null && cents !== null && (
            <Text>
              {cents > 0
                ? `We dispute the difference of ${money(cents, view.currency)}. Please confirm the conventions below, or issue a credit for that amount.`
                : 'The invoice does not bill more than the computed claim. No dispute is raised.'}
            </Text>
          )}

          <Column style={{ gap: 12 }}>
            <Heading level={2} style={{ fontSize: 18 }}>Conventions</Heading>
            <Convention name="Start" value={view.startLabel} />
            <Convention name="Return" value={view.returnLabel} />
            <Convention name="Free time" value={view.freeLabel} />
            <Convention name="Charged on" value={view.chargeBasisLabel} />
            <Convention name="Holidays" value={view.holidaysLabel} />
            <Convention name="Currency" value={view.currency} />
          </Column>

          <Column style={{ gap: 12 }}>
            <Heading level={2} style={{ fontSize: 18 }}>Limitations</Heading>
            <List type="bullet">
              {view.limitations.map((limitation, i) => (
                <ListItem key={i}>{limitation}</ListItem>
              ))}
            </List>
          </Column>
        </Column>
      </Section>
    </Page>
  );
}

export const disputeWriter: OutputWriter = async (view) => ({
  name: 'dispute.html',
  content: (await render(<DisputePage view={view} />)).html,
});
