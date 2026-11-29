import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeCharge } from './engine/clock';
import { refusalsFor } from './guardrails/registry';
import { outputWriters } from './outputs';
import { refusalHtml, refusalViewOf } from './render/refusal';
import { toCanonical } from './render/viewModel';
import type { DetentionRecord } from './model/DetentionRecord';

/**
 * Usage: tsx src/cli.ts <record.json> [--out <dir>]
 * Exit 0 with the claim files written; exit 1 with each refusal printed, refusal.html written, and no claim files;
 * exit 2 for bad usage.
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
  let unreadable = false;
  try {
    raw = JSON.parse(readFileSync(recordPath, 'utf8'));
  } catch {
    unreadable = true;
  }

  const refusals = unreadable ? [{ id: 'record-json', message: `${recordPath} is not readable JSON` }] : refusalsFor(raw);
  if (refusals.length > 0) {
    for (const refusal of refusals) console.log(`REFUSED [${refusal.id}] ${refusal.message}`);
    mkdirSync(out, { recursive: true });
    const page = join(out, 'refusal.html');
    writeFileSync(page, await refusalHtml(refusalViewOf(raw, refusals)));
    console.log(`wrote ${page}`);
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
