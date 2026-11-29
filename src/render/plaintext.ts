import type { OutputFile, OutputWriter } from '../outputs';

/** The plain-text claim: the canonical view's text, byte for byte. */
export const plaintextWriter: OutputWriter = (view): OutputFile => ({ name: 'claim.txt', content: view.text });
