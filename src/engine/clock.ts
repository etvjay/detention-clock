import { startAt, type Basis, type DetentionRecord } from '../model/DetentionRecord';

/**
 * The only place day counts and money are computed. Calendar dates are counted with UTC
 * arithmetic, so the output never depends on the process time zone or the clock.
 */

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 for a "YYYY-MM-DD" date. */
export function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

export function isoDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** 0 is Sunday, 6 is Saturday. */
export function weekday(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}

export interface ChargeDay {
  date: string;
  /** 1-based position among the charged days. */
  ordinal: number;
  /** Index into the record's tiers. */
  tier: number;
  /** Money for the day, in cents. */
  cents: number;
}

export interface Charge {
  startDate: string;
  firstCountingDay: string;
  /** The last free day, once every free day is used. Null with zero free days, or when the return came first. */
  lastFreeDay: string | null;
  freeDaysConsumed: number;
  windowEnd: string;
  chargeDays: ChargeDay[];
  chargeableDays: number;
  computedCents: number;
}

function countable(day: number, basis: Basis, holidays: ReadonlySet<string>): boolean {
  if (basis === 'calendar') return true;
  const wd = weekday(day);
  return wd !== 0 && wd !== 6 && !holidays.has(isoDate(day));
}

function tierFor(ordinal: number, tiers: DetentionRecord['tiers']): number {
  const index = tiers.findIndex((t) => t.upTo === null || ordinal <= t.upTo);
  if (index < 0) throw new Error(`no tier prices charged day ${ordinal}; run the guardrails first`);
  return index;
}

export function computeCharge(record: DetentionRecord): Charge {
  const start = startAt(record);
  if (start === undefined) throw new Error('computeCharge needs the start timestamp; run the guardrails first');
  const holidays = new Set(record.holidays ?? []);
  const startDate = dayNumber(start.slice(0, 10));
  const first = startDate + (record.startDay === 'next' ? 1 : 0);
  const returned = dayNumber(record.returnedAt.slice(0, 10));
  const end = record.returnDay === 'counts' ? returned : returned - 1;

  // Free time: the first freeDays countable days from the first counting day.
  let freeLeft = record.freeDays;
  let lastFree = first - 1;
  for (let day = first; day <= end && freeLeft > 0; day++) {
    if (countable(day, record.freeBasis, holidays)) {
      freeLeft -= 1;
      lastFree = day;
    }
  }

  // Charged days: countable days after the last free day, through the end of the window.
  // If free time was not used up before the return, nothing is charged.
  const chargeDays: ChargeDay[] = [];
  if (freeLeft === 0) {
    for (let day = lastFree + 1; day <= end; day++) {
      if (!countable(day, record.chargeBasis, holidays)) continue;
      const ordinal = chargeDays.length + 1;
      const tier = tierFor(ordinal, record.tiers);
      chargeDays.push({ date: isoDate(day), ordinal, tier, cents: Math.round(record.tiers[tier].rate * 100) });
    }
  }

  return {
    startDate: isoDate(startDate),
    firstCountingDay: isoDate(first),
    lastFreeDay: record.freeDays > 0 && freeLeft === 0 ? isoDate(lastFree) : null,
    freeDaysConsumed: record.freeDays - freeLeft,
    windowEnd: isoDate(end),
    chargeDays,
    chargeableDays: chargeDays.length,
    computedCents: chargeDays.reduce((sum, d) => sum + d.cents, 0),
  };
}
