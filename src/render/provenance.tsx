import { defineElement, prop, Text } from '@hyper-elements/react';

/**
 * One charged day's provenance: its place, date, tier and amount. It renders as a block, so it sits in a Column.
 * Text and table cells hold only inline content, so the chip does not go inside them.
 */
export const ProvenanceChip = defineElement({
  type: 'claim.ProvenanceChip',
  label: 'Provenance chip',
  description: 'One charged day: its position, date, the tier that priced it and the amount.',
  props: {
    text: prop.text({ label: 'Text', required: true, maxLength: 160 }),
    tone: prop.choice(['neutral', 'variance'] as const, { label: 'Tone', default: 'neutral' }),
  },
  render: ({ text, tone }) => <Text style={{ color: tone === 'variance' ? '#b45309' : '#374151', fontSize: 13 }}>{text}</Text>,
});
