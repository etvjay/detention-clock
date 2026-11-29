/**
 * The eight guardrails. Each reads the raw record, before any defaulting, and returns a reason
 * to refuse it, or null. A refused record gets no numbers.
 */

export interface Refusal {
  id: string;
  message: string;
}

type Raw = Record<string, unknown>;

export interface Guardrail {
  readonly id: string;
  /** A reason to refuse the record, or null when this rule passes. */
  check(record: Raw): string | null;
}

const CONVENTIONS: Record<string, readonly string[]> = {
  startConvention: ['discharge', 'availability'],
  startDay: ['counts', 'next'],
  returnDay: ['counts', 'excluded'],
  freeBasis: ['calendar', 'working'],
  chargeBasis: ['calendar', 'working'],
};

const CURRENCY = /^[A-Z]{3}$/;
const CONTAINER = /^[A-Z]{4}\d{7}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function isCalendarDate(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function isLocalTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = LOCAL_TIME.exec(value);
  return m !== null && isCalendarDate(value.slice(0, 10)) && Number(m[4]) < 24 && Number(m[5]) < 60;
}

export const guardrails: readonly Guardrail[] = [
  {
    id: 'start-timestamp-missing',
    check(r) {
      if (r.startConvention === 'availability' && typeof r.availableAt !== 'string') {
        return 'availableAt is required when startConvention is availability';
      }
      if (r.startConvention === 'discharge' && typeof r.dischargedAt !== 'string') {
        return 'dischargedAt is required when startConvention is discharge';
      }
      return null;
    },
  },
  {
    id: 'timestamps-malformed-or-out-of-order',
    check(r) {
      const problems: string[] = [];
      const named: Array<[string, unknown]> = [];
      if (r.startConvention === 'availability') named.push(['availableAt', r.availableAt]);
      if (r.startConvention === 'discharge') named.push(['dischargedAt', r.dischargedAt]);
      if (r.gateOutAt !== undefined) named.push(['gateOutAt', r.gateOutAt]);
      named.push(['returnedAt', r.returnedAt]);
      const readable: Array<[string, string]> = [];
      for (const [key, value] of named) {
        if (value === undefined) {
          if (key === 'returnedAt') problems.push('returnedAt is required');
          continue; // a missing start is reported by start-timestamp-missing
        }
        if (!isLocalTime(value)) {
          problems.push(`${key} must be a local time as YYYY-MM-DDTHH:mm`);
          continue;
        }
        readable.push([key, value]);
      }
      for (let i = 1; i < readable.length; i++) {
        const [key, value] = readable[i];
        const [prevKey, prevValue] = readable[i - 1];
        if (value < prevValue) problems.push(`${key} (${value}) is earlier than ${prevKey} (${prevValue})`);
      }
      return problems.length > 0 ? problems.join('; ') : null;
    },
  },
  {
    id: 'tier-caps-invalid',
    check(r) {
      const tiers: unknown = r.tiers;
      if (!Array.isArray(tiers) || tiers.length === 0) return 'tiers must be a non-empty list';
      const problems: string[] = [];
      let previous = 0;
      tiers.forEach((tier: unknown, i: number) => {
        const label = `tier ${i + 1}`;
        if (!isObject(tier)) {
          problems.push(`${label} must be an object`);
          return;
        }
        if (typeof tier.rate !== 'number' || !(tier.rate > 0)) problems.push(`${label} rate must be above zero`);
        if (i === tiers.length - 1) {
          if (tier.upTo !== null) problems.push('the last tier must be open (upTo null)');
          return;
        }
        if (tier.upTo === null) {
          problems.push(`${label} is open, but only the last tier may be`);
        } else if (!isWhole(tier.upTo) || tier.upTo < 1) {
          problems.push(`${label} cap must be a whole number of days, 1 or more`);
        } else if (tier.upTo <= previous) {
          problems.push(`${label} cap must be higher than the tier before it`);
        } else {
          previous = tier.upTo;
        }
      });
      return problems.length > 0 ? problems.join('; ') : null;
    },
  },
  {
    id: 'holidays-missing-for-working-basis',
    check(r) {
      const working = r.freeBasis === 'working' || r.chargeBasis === 'working';
      if (r.holidays === undefined) {
        return working ? 'holidays is required when a basis is working (use [] for none)' : null;
      }
      const valid = Array.isArray(r.holidays) && r.holidays.every((h) => typeof h === 'string' && isCalendarDate(h));
      return valid ? null : 'holidays must be a list of YYYY-MM-DD dates';
    },
  },
  {
    id: 'timezone-missing-or-invalid',
    check(r) {
      if (typeof r.timezone !== 'string' || r.timezone.length === 0) {
        return 'timezone is required, as an IANA zone such as America/Los_Angeles';
      }
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: r.timezone });
        return null;
      } catch {
        return `timezone ${r.timezone} is not a valid IANA zone`;
      }
    },
  },
  {
    id: 'day-counts-invalid',
    check(r) {
      const problems: string[] = [];
      if (!isWhole(r.freeDays)) problems.push('freeDays must be a whole number of days, 0 or more');
      if (isObject(r.invoice)) {
        if (!isWhole(r.invoice.billedDays)) {
          problems.push('invoice.billedDays is required and must be a whole number, 0 or more');
        }
        const amount = r.invoice.billedAmount;
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
          problems.push('invoice.billedAmount must be a number, 0 or more');
        }
      }
      return problems.length > 0 ? problems.join('; ') : null;
    },
  },
  {
    id: 'convention-undeclared',
    check(r) {
      const problems: string[] = [];
      for (const [key, allowed] of Object.entries(CONVENTIONS)) {
        if (typeof r[key] !== 'string' || !allowed.includes(r[key] as string)) {
          problems.push(`${key} must be one of ${allowed.join(', ')}`);
        }
      }
      if (typeof r.currency !== 'string' || !CURRENCY.test(r.currency)) {
        problems.push('currency must be a 3-letter ISO 4217 code');
      }
      if (r.invoice !== undefined) {
        if (!isObject(r.invoice)) {
          problems.push('invoice must be an object');
        } else if (typeof r.invoice.currency !== 'string' || !CURRENCY.test(r.invoice.currency)) {
          problems.push('invoice.currency must be a 3-letter ISO 4217 code');
        }
      }
      return problems.length > 0 ? `not declared: ${problems.join('; ')}` : null;
    },
  },
  {
    id: 'container-number-shape',
    check(r) {
      return typeof r.container === 'string' && CONTAINER.test(r.container)
        ? null
        : 'container must be 4 letters and 7 digits, the ISO 6346 shape (for example TESU1234567)';
    },
  },
];

/** Every reason to refuse a raw record, from every guardrail. Empty means the record may be computed. */
export function refusalsFor(raw: unknown): Refusal[] {
  if (!isObject(raw)) return [{ id: 'convention-undeclared', message: 'the record must be a JSON object' }];
  const refusals: Refusal[] = [];
  for (const guardrail of guardrails) {
    const message = guardrail.check(raw);
    if (message !== null) refusals.push({ id: guardrail.id, message });
  }
  return refusals;
}
