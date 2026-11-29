import { defineElement, prop, Span } from '@hyper-elements/react';

/** One charged day's provenance: its place, date, tier and amount, written beside the money. */
export const ProvenanceChip = defineElement({
  type: 'claim.ProvenanceChip',
  label: 'Provenance chip',
  description: 'One charged day: its position, date, the tier that priced it and the amount.',
  props: {
    text: prop.text({ label: 'Text', required: true, maxLength: 160 }),
    tone: prop.choice(['neutral', 'variance'] as const, { label: 'Tone', default: 'neutral' }),
  },
  render: ({ text, tone }) => <Span style={{ color: tone === 'variance' ? '#b45309' : '#374151' }}>{text}</Span>,
});
