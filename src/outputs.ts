import type { CanonicalView } from './render/viewModel';

export interface OutputFile {
  name: string;
  content: string | Uint8Array;
}

/** Each writer turns the canonical view into one file. Output lanes register their writers here. */
export type OutputWriter = (view: CanonicalView) => OutputFile | Promise<OutputFile>;

export const outputWriters: readonly OutputWriter[] = [(view) => ({ name: 'claim.txt', content: view.text })];
