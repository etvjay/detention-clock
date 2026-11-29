import { Column, Heading, List, ListItem, Page, Row, Section, Text, render, token } from '@hyper-elements/react';
import { claimTheme } from '../../src/render/theme';
import { money, type CanonicalView } from '../../src/render/viewModel';
import type { OutputWriter } from '../../src/outputs';

const NOT_COMPARED = 'not compared';

const signedDays = (days: number) => (days > 0 ? `+${days}` : `${days}`);
const signedMoney = (cents: number, currency: string) => (cents > 0 ? `+${money(cents, currency)}` : money(cents, currency));

const muted = token('colors.muted');
const rule = token('colors.rule');
const navy = token('colors.navy');
const onNavy = token('colors.onNavy');
const accent = token('colors.accent');
const rowRule = { width: 1, style: 'solid', color: rule } as const;

/** A section label in the left gutter, with its content to the right. The row stacks on phones. */
function Gutter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Row style={{ gap: 24 }}>
      <Column style={{ width: 128 }}>
        <Text style={{ color: muted, fontSize: 13 }}>{label}</Text>
      </Column>
      <Column style={{ flex: 1, gap: 8 }}>{children}</Column>
    </Row>
  );
}

function Convention({ name, value }: { name: string; value: string }) {
  return (
    <Row style={{ gap: 16, padding: [8, 0], border: { bottom: rowRule } }}>
      <Column style={{ width: 110 }}>
        <Text style={{ color: muted, fontSize: 13 }}>{name}</Text>
      </Column>
      <Column style={{ flex: 1 }}>
        <Text style={{ fontSize: 13 }}>{value}</Text>
      </Column>
    </Row>
  );
}

/** One label over one figure. The figure is right-aligned, and moves to the left on phones. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Column style={{ gap: 2, flex: 1 }}>
      <Text style={{ color: muted, fontSize: 13, textAlign: 'right', mobile: { textAlign: 'left' } }}>{label}</Text>
      <Text style={{ fontFamily: token('fonts.mono'), fontSize: 16, textAlign: 'right', mobile: { textAlign: 'left' } }}>{value}</Text>
    </Column>
  );
}

/** One measure: computed, billed and the difference. The Row stacks on phones, so no figure wraps mid-number. */
function Measure({ name, computed, billed, difference }: { name: string; computed: string; billed: string; difference: string }) {
  return (
    <Row style={{ gap: 12, padding: [8, 0], border: { bottom: rowRule } }}>
      <Column style={{ width: 72 }}>
        <Text style={{ fontWeight: 700 }}>{name}</Text>
      </Column>
      <Figure label="Computed" value={computed} />
      <Figure label="Billed" value={billed} />
      <Figure label="Difference" value={difference} />
    </Row>
  );
}

/** The dispute notice for the carrier's billing team. Every figure comes from the view. */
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
  const heroColor = inv !== null && inv.varianceLabel !== null ? accent : token('colors.onNavy');

  return (
    <Page theme={claimTheme} title={`Dispute notice, ${view.container}`} lang="en" width={720} style={{ color: token('colors.ink'), fontFamily: token('fonts.body'), backgroundColor: token('colors.paper') }}>
      <Section style={{ backgroundColor: navy, padding: 32, mobile: { padding: 20 } }}>
        <Column style={{ gap: 12 }}>
          <Text style={{ color: onNavy, fontSize: 14 }}>{`Dispute notice. Container ${view.container}. Carrier ${view.carrier}.`}</Text>
          <Heading level={1} style={{ fontSize: 56, fontWeight: 300, lineHeight: 1.1, fontFamily: token('fonts.mono'), color: heroColor, mobile: { fontSize: 34 } }}>
            {heroFigure}
          </Heading>
          <Text style={{ color: onNavy }}>{heroSub}</Text>
        </Column>
      </Section>

      <Section style={{ padding: 32, mobile: { padding: 20 } }}>
        <Column style={{ gap: 32 }}>
          {inv !== null && (
            <Gutter label="Computed and billed">
              <Column style={{ gap: 0 }}>
                <Measure name="Days" computed={`${view.chargeableDays}`} billed={`${inv.billedDays}`} difference={days === null ? NOT_COMPARED : signedDays(days)} />
                <Measure
                  name="Amount"
                  computed={compared ? view.computedLabel : NOT_COMPARED}
                  billed={compared ? inv.billedLabel : NOT_COMPARED}
                  difference={cents === null ? NOT_COMPARED : signedMoney(cents, view.currency)}
                />
              </Column>
              {inv !== null && cents !== null && (
                <Text style={{ padding: [8, 0, 0, 0] }}>
                  {cents > 0
                    ? `We dispute the difference of ${money(cents, view.currency)}. Please confirm the conventions below, or issue a credit for that amount.`
                    : 'The invoice does not bill more than the computed claim. No dispute is raised.'}
                </Text>
              )}
            </Gutter>
          )}

          <Gutter label="Conventions">
            <Column style={{ gap: 0 }}>
              <Convention name="Start" value={view.startLabel} />
              <Convention name="Return" value={view.returnLabel} />
              <Convention name="Free time" value={view.freeLabel} />
              <Convention name="Charged on" value={view.chargeBasisLabel} />
              <Convention name="Holidays" value={view.holidaysLabel} />
              <Convention name="Currency" value={view.currency} />
            </Column>
          </Gutter>

          <Gutter label="Limitations">
            <List type="bullet" style={{ fontSize: 13, gap: 6 }}>
              {view.limitations.map((limitation, i) => (
                <ListItem key={i}>{limitation}</ListItem>
              ))}
            </List>
          </Gutter>
        </Column>
      </Section>
    </Page>
  );
}

export const disputeWriter: OutputWriter = async (view) => ({
  name: 'dispute.html',
  content: (await render(<DisputePage view={view} />)).html,
});
