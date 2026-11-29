import type { CanonicalView } from './render/viewModel';
import { plaintextWriter } from './render/plaintext';
import { worksheetWriter } from './render/worksheet';
import { emailWriter } from './render/email';
import { disputeWriter } from '../app/dispute/index';
import { pdfWriter } from './pdf/claimPdf';

export interface OutputFile {
  name: string;
  content: string | Uint8Array;
}

/** Each writer turns the canonical view into one file. Every writer reads the same view, so every file states the same numbers. */
export type OutputWriter = (view: CanonicalView) => OutputFile | Promise<OutputFile>;

/** Every output the CLI writes, in the order it writes them. */
export const outputWriters: readonly OutputWriter[] = [plaintextWriter, worksheetWriter, emailWriter, disputeWriter, pdfWriter];
