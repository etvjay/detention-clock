import { render, Column, Email, Heading, List, ListItem, Span, Text, token } from '@hyper-elements/react';
import type { OutputFile, OutputWriter } from '../outputs';
import type { CanonicalView } from './viewModel';
import { claimTheme } from './theme';

const ASK = 'Please confirm these conventions, or tell us which convention you applied.';

/** One-line inbox preview, built from view values only. */
export function previewTextFor(view: CanonicalView): string {
  return `Detention claim for ${view.container}: ${view.chargeableDays} charged days, ${view.computedLabel}`;
}

/** The note the claimant sends to the carrier's billing team. */
export function CarrierEmail({ view }: { view: CanonicalView }) {
  const invoice = view.invoice;
  return (
    <Email theme={claimTheme} previewText={previewTextFor(view)} style={{ color: token('colors.ink'), backgroundColor: token('colors.ground'), gap: 12 }}>
      <Column style={{ apply: ['card'] }}>
        <Heading level={1} style={{ fontSize: 22, color: token('colors.navy') }}>
          {`Detention claim for ${view.container}`}
        </Heading>
        <Text style={{ fontSize: 12, color: token('colors.muted') }}>Computed charge</Text>
        <Text style={{ fontSize: 36, fontWeight: 300, textAlign: 'right', color: token('colors.navy') }}>{view.computedLabel}</Text>
        <Text>{`We computed ${view.chargeableDays} charged days, ${view.computedLabel}, under the conventions below.`}</Text>
        {invoice ? (
          <Column style={{ gap: 6 }}>
            <Text>{`Your invoice bills ${invoice.billedDays} days, ${invoice.billedLabel}.`}</Text>
            {invoice.varianceLabel !== null ? (
              <Text>
                <Span style={{ color: token('colors.accentInk') }}>{`Difference: ${invoice.varianceLabel}.`}</Span>
              </Text>
            ) : (
              <Text>{'The currencies differ, so no money difference is stated.'}</Text>
            )}
          </Column>
        ) : null}
        <Heading level={2} style={{ fontSize: 16, color: token('colors.muted') }}>Conventions</Heading>
        <List>
          <ListItem>{`Start: ${view.startLabel}`}</ListItem>
          <ListItem>{`Return: ${view.returnLabel}`}</ListItem>
          <ListItem>{`Free time: ${view.freeLabel}`}</ListItem>
          <ListItem>{`Charged on: ${view.chargeBasisLabel}`}</ListItem>
          <ListItem>{`Holidays: ${view.holidaysLabel}`}</ListItem>
          <ListItem>{`Currency: ${view.currency}`}</ListItem>
        </List>
        <Text>{ASK}</Text>
        <Heading level={2} style={{ fontSize: 16, color: token('colors.muted') }}>Limitations</Heading>
        <List>
          {view.limitations.map((limitation, i) => (
            <ListItem key={i}>{limitation}</ListItem>
          ))}
        </List>
      </Column>
    </Email>
  );
}

/** Renders the carrier email and returns the full render result (html, diagnostics). */
export function renderEmail(view: CanonicalView) {
  return render(<CarrierEmail view={view} />);
}

export const emailWriter: OutputWriter = async (view): Promise<OutputFile> => ({
  name: 'carrier-email.html',
  content: (await renderEmail(view)).html,
});
