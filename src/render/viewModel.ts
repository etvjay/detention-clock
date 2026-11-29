import { dayNumber, isoDate, weekday, type Charge } from '../engine/clock';
import { startAt, type DetentionRecord, type Tier } from '../model/DetentionRecord';

/** Limits every claim states. The first is the combined-window limitation. */
export const LIMITATIONS: readonly string[] = [
  "Combined per-diem window: one allowance covers terminal and equipment time. Carriers that bill demurrage and detention separately may compute a different number. We compute one window, and we refuse a record that doesn't declare its own conventions.",
  'Weekends are Saturday and Sunday. Holidays are only the dates the record lists; none are looked up.',
  'Gate-out is shown for provenance only and does not change the window.',
  'Federal billing and dispute rules (46 CFR 541.6 and 541.8) are not modeled. This is not legal advice.',
];

const SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Money in cents, written with a fixed format (no locale). */
export function money(cents: number, currency: string): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const symbol = SYMBOLS[currency] ?? `${currency} `;
  return `${sign}${symbol}${whole}.${String(abs % 100).padStart(2, '0')}`;
}

const signedMoney = (cents: number, currency: string) => `${cents > 0 ? '+' : ''}${money(cents, currency)}`;
const signedDays = (days: number) => `${days > 0 ? '+' : ''}${days} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
const basisWord = (basis: 'calendar' | 'working') => (basis === 'working' ? 'working days' : 'calendar days');

/** The charged days one tier prices: from the day after the previous tier's cap, to its own cap (null: no cap). */
function coverage(tiers: Tier[], index: number): { from: number; to: number | null } {
  return { from: index === 0 ? 1 : (tiers[index - 1].upTo ?? 0) + 1, to: tiers[index].upTo };
}

function coversWords(from: number, to: number | null): string {
  if (to === null) return `charged days ${from} and later`;
  return from === to ? `charged day ${from}` : `charged days ${from} to ${to}`;
}

export function dateLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${WEEKDAYS[weekday(dayNumber(iso))]} ${MONTHS[m - 1]} ${d}`;
}

export interface ChargedDayView {
  date: string;
  label: string;
  ordinal: number;
  tierNumber: number;
  amount: string;
  /** Provenance for one charged day: its place in the charge, and the charged days its tier covers. */
  provenance: string;
}

export interface InvoiceView {
  billedDays: number;
  billedLabel: string;
  varianceDays: number | null;
  varianceCents: number | null;
  varianceLabel: string | null;
}

export interface CanonicalView {
  title: string;
  container: string;
  carrier: string;
  currency: string;
  startLabel: string;
  returnLabel: string;
  freeLabel: string;
  chargeBasisLabel: string;
  holidaysLabel: string;
  chargedDays: ChargedDayView[];
  chargeableDays: number;
  computedCents: number;
  computedLabel: string;
  invoice: InvoiceView | null;
  limitations: string[];
  /** The claim as plain text: LF line endings and one trailing newline. */
  text: string;
}

/** The one view every output reads. Pure: no I/O, no locale, no clock. */
export function toCanonical(record: DetentionRecord, charge: Charge): CanonicalView {
  const { currency } = record;
  const start = startAt(record) as string;
  const startLabel = `${record.startConvention} ${start.replace('T', ' ')} (${record.timezone})`;
  const returnLabel = `${record.returnedAt.replace('T', ' ')} (${record.timezone})`;

  let freeLabel: string;
  if (record.freeDays === 0) {
    freeLabel = 'none (zero free days declared)';
  } else if (charge.lastFreeDay !== null) {
    freeLabel = `${record.freeDays} ${basisWord(record.freeBasis)}, counted from ${dateLabel(charge.firstCountingDay)}; last free day ${dateLabel(charge.lastFreeDay)}`;
  } else {
    freeLabel = `${charge.freeDaysConsumed} of ${record.freeDays} ${basisWord(record.freeBasis)} used before the return; no charge`;
  }

  const holidaysLabel = record.holidays && record.holidays.length > 0 ? record.holidays.map(dateLabel).join(', ') : 'none listed';

  const chargedDays: ChargedDayView[] = charge.chargeDays.map((d) => {
    const label = dateLabel(d.date);
    const amount = money(d.cents, currency);
    const { from, to } = coverage(record.tiers, d.tier);
    return {
      date: d.date,
      label,
      ordinal: d.ordinal,
      tierNumber: d.tier + 1,
      amount,
      provenance: `Charged day ${d.ordinal} of ${charge.chargeableDays}. Tier ${d.tier + 1} covers ${coversWords(from, to)}.`,
    };
  });

  const limitations = [...LIMITATIONS];
  let invoice: InvoiceView | null = null;
  if (record.invoice) {
    const inv = record.invoice;
    const sameCurrency = inv.currency === currency;
    const billedCents = Math.round(inv.billedAmount * 100);
    const varianceDays = sameCurrency ? inv.billedDays - charge.chargeableDays : null;
    const varianceCents = sameCurrency ? billedCents - charge.computedCents : null;
    if (!sameCurrency) {
      limitations.push(`Invoice currency ${inv.currency} differs from the record's ${currency}, so no money variance is computed.`);
    }
    invoice = {
      billedDays: inv.billedDays,
      billedLabel: money(billedCents, inv.currency),
      varianceDays,
      varianceCents,
      varianceLabel:
        varianceDays === null || varianceCents === null
          ? null
          : `${signedDays(varianceDays)}, ${signedMoney(varianceCents, currency)}`,
    };
  }

  const computedLabel = money(charge.computedCents, currency);
  const title = 'Detention per-diem claim';
  const lines: string[] = [
    title,
    '',
    `Container: ${record.container}`,
    `Carrier: ${record.carrier ?? 'not declared'}`,
    `Start: ${startLabel}`,
    `Return: ${returnLabel}`,
    `Free time: ${freeLabel}`,
    `Charged after free time on ${basisWord(record.chargeBasis)}; holidays: ${holidaysLabel}`,
    '',
    `Charged days: ${charge.chargeableDays}`,
    ...chargedDays.map((d) => `  ${d.ordinal}. ${d.label} | tier ${d.tierNumber} | ${d.amount}`),
    `Computed charge: ${computedLabel}`,
    '',
  ];
  if (invoice === null) {
    lines.push('Invoice: none supplied; no variance computed.');
  } else {
    lines.push(`Invoice claim: ${invoice.billedDays} days, ${invoice.billedLabel}`);
    lines.push(
      invoice.varianceLabel === null
        ? 'Invoice variance: not computed (currency differs; see Limitations).'
        : `Variance: ${invoice.varianceLabel} (billed minus computed)`,
    );
  }
  lines.push('', 'Limitations:', ...limitations.map((l) => `- ${l}`), '');

  return {
    title,
    container: record.container,
    carrier: record.carrier ?? 'not declared',
    currency,
    startLabel,
    returnLabel,
    freeLabel,
    chargeBasisLabel: basisWord(record.chargeBasis),
    holidaysLabel,
    chargedDays,
    chargeableDays: charge.chargeableDays,
    computedCents: charge.computedCents,
    computedLabel,
    invoice,
    limitations,
    text: lines.join('\n'),
  };
}
