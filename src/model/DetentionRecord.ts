/**
 * The record a claim is built from. Every convention is declared and nothing is defaulted:
 * a record that leaves one out is refused before any number is computed.
 */

export type Basis = 'calendar' | 'working';
export type StartConvention = 'discharge' | 'availability';
export type StartDay = 'counts' | 'next';
export type ReturnDay = 'counts' | 'excluded';

export interface Tier {
  /** Last charged day this tier prices, inclusive. Null on the last tier only. */
  upTo: number | null;
  /** Money per charged day, in the record's currency. */
  rate: number;
}

export interface InvoiceClaim {
  billedDays: number;
  billedAmount: number;
  currency: string;
}

/** Local times are "YYYY-MM-DDTHH:mm", read in the record's own timezone. */
export interface DetentionRecord {
  container: string;
  carrier?: string;
  currency: string;
  timezone: string;
  startConvention: StartConvention;
  dischargedAt?: string;
  availableAt?: string;
  startDay: StartDay;
  gateOutAt?: string;
  returnedAt: string;
  returnDay: ReturnDay;
  freeDays: number;
  freeBasis: Basis;
  chargeBasis: Basis;
  holidays?: string[];
  tiers: Tier[];
  invoice?: InvoiceClaim;
}

/** The timestamp the window starts from, per the record's convention. */
export function startAt(record: DetentionRecord): string | undefined {
  return record.startConvention === 'discharge' ? record.dischargedAt : record.availableAt;
}
