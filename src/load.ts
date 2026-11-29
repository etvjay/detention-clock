import { readFileSync } from 'node:fs';
import { computeCharge } from './engine/clock';
import { refusalsFor } from './guardrails/registry';
import type { DetentionRecord } from './model/DetentionRecord';
import { toCanonical, type CanonicalView } from './render/viewModel';

/** The canonical view of a record that passes every guardrail. Throws with the named refusals otherwise. */
export function canonicalOf(raw: unknown): CanonicalView {
  const refusals = refusalsFor(raw);
  if (refusals.length > 0) {
    throw new Error(refusals.map((r) => `[${r.id}] ${r.message}`).join('\n'));
  }
  const record = raw as DetentionRecord;
  return toCanonical(record, computeCharge(record));
}

/** Reads a record file and returns its canonical view. */
export function loadCanonical(path: string): CanonicalView {
  return canonicalOf(JSON.parse(readFileSync(path, 'utf8')));
}
