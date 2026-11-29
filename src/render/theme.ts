import { defineTheme } from '@hyper-elements/react';

/** The claim's look, once: every root that takes this theme reads these tokens. */
export const claimTheme = defineTheme({
  colors: {
    ink: '#111827',
    muted: '#6b7280',
    rule: '#e5e7eb',
    paper: '#ffffff',
    ground: '#f5f5f4',
    variance: '#b45309',
    navy: '#0b2a3c',
    onNavy: '#c9d6df',
    band: '#e9eef2',
    accent: '#ff5a1f',
    accentInk: '#c2410c',
    mutedOnBand: '#4b5563',
    bandRule: '#cfd8df',
  },
  fonts: {
    body: 'Arial, Helvetica, sans-serif',
    mono: 'ui-monospace, Menlo, Consolas, monospace',
  },
  styles: {
    card: { backgroundColor: '#ffffff', padding: 24, gap: 12, borderRadius: 8 },
  },
});
