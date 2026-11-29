import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeCharge } from './engine/clock';
import { refusalsFor } from './guardrails/registry';
import { outputWriters } from './outputs';
import { toCanonical } from './render/viewModel';
import type { DetentionRecord } from './model/DetentionRecord';

/**
 * Usage: tsx src/cli.ts <record.json> [--out <dir>]
 * Exit 0 with files written; exit 1 with each refusal printed and nothing written; exit 2 for bad usage.
 */
export async function main(args: string[]): Promise<number> {
  const outIndex = args.indexOf('--out');
  const out = outIndex >= 0 ? args[outIndex + 1] : 'dist';
  const recordPath = args.find((arg, i) => !arg.startsWith('--') && i !== outIndex + 1);
  if (!recordPath || !out) {
    console.error('usage: tsx src/cli.ts <record.json> [--out <dir>]');
    return 2;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(recordPath, 'utf8'));
  } catch {
    console.log(`REFUSED [record-json] ${recordPath} is not readable JSON`);
    return 1;
  }

  const refusals = refusalsFor(raw);
  if (refusals.length > 0) {
    for (const refusal of refusals) console.log(`REFUSED [${refusal.id}] ${refusal.message}`);
    return 1;
  }

  const record = raw as DetentionRecord;
  const view = toCanonical(record, computeCharge(record));
  mkdirSync(out, { recursive: true });
  for (const writer of outputWriters) {
    const file = await writer(view);
    writeFileSync(join(out, file.name), file.content);
    console.log(`wrote ${join(out, file.name)}`);
  }
  console.log(`charged ${view.chargeableDays} days, computed ${view.computedLabel}`);
  return 0;
}

main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});
