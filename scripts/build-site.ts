import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

/** Builds site/: the real outputs for fixture A and fixture B (refused), plus an index page. Nothing is fetched at view time. */
const out = 'site';

function cli(record: string, dir: string, expectedExit: number) {
  const run = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', record, '--out', dir], { encoding: 'utf8' });
  if (run.status !== expectedExit) {
    throw new Error(`${record}: exit ${run.status}, expected ${expectedExit}\n${run.stdout}${run.stderr}`);
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cli('fixtures/records/A.json', `${out}/sample`, 0);
cli('fixtures/records/B.json', `${out}/refused`, 1);
writeFileSync(`${out}/.nojekyll`, '');

const claim = readFileSync(`${out}/sample/claim.txt`, 'utf8');
const pick = (label: string) => {
  const m = claim.match(new RegExp('^' + label + ': (.+)' + '$', 'm'));
  if (!m) throw new Error(`claim.txt has no "${label}" line`);
  return m[1];
};
const computed = pick('Computed charge');
const days = pick('Charged days');
const invoice = pick('Invoice claim');
const variance = pick('Variance').replace(' (billed minus computed)', '');

const files: Array<[string, string, string]> = [
  ['sample/worksheet.html', 'Worksheet', 'The claim checked line by line, with one row for each charged day.'],
  ['sample/dispute.html', 'Dispute notice', 'The variance as the headline, with computed and billed side by side.'],
  ['sample/carrier-email.html', 'Carrier email', 'A note to the carrier\'s billing team that asks them to confirm the conventions.'],
  ['sample/claim.pdf', 'Claim PDF', 'The claim as a PDF. Every charged day is printed.'],
  ['sample/claim.txt', 'Plain text', 'The same claim as plain text.'],
  ['refused/refusal.html', 'Refusal page', 'The same record without an availability time. It names the failed check and computes no charge.'],
];

const items = files
  .map(([href, name, note]) => `<li><a href="${href}">${name}</a><span>${note}</span></li>`)
  .join('\n');

writeFileSync(
  `${out}/index.html`,
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Detention Clock: sample outputs</title>
<style>
body{margin:0;font:16px/1.5 Arial,Helvetica,sans-serif;color:#111827;background:#fff}
header{background:#0b2a3c;color:#c9d6df;padding:40px 24px}
header div,main{max-width:720px;margin:0 auto}
h1{margin:0 0 8px;font-size:15px;font-weight:700;color:#c9d6df}
.fig{display:block;color:#fff;font-size:56px;font-weight:300;line-height:1.1}
.var{color:#ff5a1f;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:22px}
main{padding:32px 24px 56px}
ul{list-style:none;margin:0 0 32px;padding:0}
li{display:flex;gap:24px;padding:12px 0;border-bottom:1px solid #e5e7eb}
li a{flex:0 0 140px;font-weight:700;color:#0b2a3c}
li span{color:#4b5563;font-size:14px}
p{margin:0 0 12px}
small{color:#4b5563}
@media(max-width:560px){.fig{font-size:44px}li{flex-direction:column;gap:2px}li a{flex:none}}
</style>
</head>
<body>
<header><div>
<h1>Detention Clock: sample outputs</h1>
<span class="fig">${computed}</span>
<p>${days} charged days after free time. Invoice: ${invoice}.</p>
<span class="var">${variance}</span>
</div></header>
<main>
<p>These are the real files the command-line tool wrote for its sample record. The record is invented and labeled SYNTHETIC. It is not a real bill.</p>
<ul>
${items}
</ul>
<p><small>Built from <a href="https://github.com/etvjay/detention-clock">the repository</a> by CI on every push. Run it yourself with <code>npm ci &amp;&amp; npm run demo</code>.</small></p>
</main>
</body>
</html>
`,
);
console.log(`site: wrote ${out}/`);
