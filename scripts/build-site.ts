import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { refusalsFor, guardrails } from '../src/guardrails/registry';
import { refusalHtml, refusalViewOf } from '../src/render/refusal';
import { LIMITATIONS } from '../src/render/viewModel';

/**
 * Builds site/: the tool's real outputs for fixture A, the five edge records and eight deliberately broken records,
 * plus an index page that previews them. Every figure on the index is read from a generated file.
 */
const out = 'site';
const A = JSON.parse(readFileSync('fixtures/records/A.json', 'utf8')) as Record<string, unknown>;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function cli(record: string, dir: string, expectedExit: number) {
  const run = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', record, '--out', dir], { encoding: 'utf8' });
  if (run.status !== expectedExit) throw new Error(`${record}: exit ${run.status}, expected ${expectedExit}\n${run.stdout}${run.stderr}`);
}

function claimLine(dir: string, label: string): string {
  const m = readFileSync(`${out}/${dir}/claim.txt`, 'utf8').match(new RegExp('^' + label + ': (.+)' + '$', 'm'));
  if (!m) throw new Error(`${dir}/claim.txt has no "${label}" line`);
  return m[1];
}

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/refusals`, { recursive: true });
writeFileSync(`${out}/.nojekyll`, '');

cli('fixtures/records/A.json', `${out}/sample`, 0);
cli('fixtures/records/B.json', `${out}/refused`, 1);

const variants = [
  ['cap-6', 'Tier 1 ends at day 6'],
  ['no-holiday', 'No holiday listed'],
  ['return-excluded', 'Return day left out'],
  ['returned-in-free-time', 'Returned inside free time'],
  ['zero-free', 'No free days'],
] as const;
const variantCards = variants.map(([id, title]) => {
  cli(`fixtures/records/edges/${id}.json`, `${out}/records/${id}`, 0);
  const rec = JSON.parse(readFileSync(`fixtures/records/edges/${id}.json`, 'utf8')) as Record<string, unknown>;
  const changed = Object.keys(rec).filter((k) => JSON.stringify(rec[k]) !== JSON.stringify(A[k]));
  const diff = changed.map((k) => `${k}: ${JSON.stringify(A[k])} to ${JSON.stringify(rec[k])}`).join('; ');
  return { id, title, diff, days: claimLine(`records/${id}`, 'Charged days'), computed: claimLine(`records/${id}`, 'Computed charge') };
});

const breaks: Record<string, [string, (r: Record<string, unknown>) => void]> = {
  'start-timestamp-missing': ['Remove availableAt', (r) => void delete r.availableAt],
  'timestamps-malformed-or-out-of-order': ['Return before the start', (r) => void (r.returnedAt = '2026-12-01T08:00')],
  'tier-caps-invalid': ['Tier caps that fall: 5, then 3', (r) => void (r.tiers = [{ upTo: 5, rate: 90 }, { upTo: 3, rate: 100 }, { upTo: null, rate: 180 }])],
  'holidays-missing-for-working-basis': ['Remove the holidays field', (r) => void delete r.holidays],
  'timezone-missing-or-invalid': ['A timezone that does not exist', (r) => void (r.timezone = 'Mars/Olympus')],
  'day-counts-invalid': ['Free days of -1', (r) => void (r.freeDays = -1)],
  'convention-undeclared': ['Remove startDay', (r) => void delete r.startDay],
  'container-number-shape': ['Six digits instead of seven', (r) => void (r.container = 'TESU123456')],
};
const refusalCards: Array<{ id: string; what: string; message: string }> = [];
for (const g of guardrails) {
  const spec = breaks[g.id];
  if (!spec) throw new Error(`no broken record for guardrail ${g.id}`);
  const record = JSON.parse(JSON.stringify(A)) as Record<string, unknown>;
  spec[1](record);
  const hits = refusalsFor(record);
  const hit = hits.find((h) => h.id === g.id);
  if (!hit) throw new Error(`breaking "${spec[0]}" did not trigger ${g.id}: ${JSON.stringify(hits)}`);
  writeFileSync(`${out}/refusals/${g.id}.html`, await refusalHtml(refusalViewOf(record, hits)));
  refusalCards.push({ id: g.id, what: spec[0], message: hit.message });
}

const pdfPreview = 'docs/img/claim-pdf-page-1.png';
if (!existsSync(pdfPreview)) throw new Error(`${pdfPreview} is missing; the Claim PDF card needs it`);
copyFileSync(pdfPreview, `${out}/claim-pdf-page-1.png`);

const computed = claimLine('sample', 'Computed charge');
const days = claimLine('sample', 'Charged days');
const invoice = claimLine('sample', 'Invoice claim');
const variance = claimLine('sample', 'Variance').replace(' (billed minus computed)', '');

const frame = (src: string, w: number, title: string) =>
  `<div class="thumb" data-w="${w}"><iframe src="${src}" title="${esc(title)}" loading="lazy" tabindex="-1" width="${w}" height="1200"></iframe></div>`;

const outputs: Array<{ tag: string; title: string; note: string; href: string; thumb: string }> = [
  { tag: 'Page, 720 px', title: 'Worksheet', note: 'The claim checked line by line, with one row and one provenance line for each charged day.', href: 'sample/worksheet.html', thumb: frame('sample/worksheet.html', 720, 'Worksheet preview') },
  { tag: 'Page, 720 px', title: 'Dispute notice', note: 'The variance is the headline, with computed and billed side by side and the conventions the claim rests on.', href: 'sample/dispute.html', thumb: frame('sample/dispute.html', 720, 'Dispute notice preview') },
  { tag: 'Email, 600 px', title: 'Carrier email', note: 'A note to the carrier\'s billing team. It asks them to confirm the conventions or name the one they applied.', href: 'sample/carrier-email.html', thumb: frame('sample/carrier-email.html', 600, 'Carrier email preview') },
  { tag: 'Document, US Letter', title: 'Claim PDF', note: 'Every charged day is printed. A long claim runs over more than one page.', href: 'sample/claim.pdf', thumb: `<div class="thumb pdf"><img src="claim-pdf-page-1.png" alt="First page of the claim PDF" loading="lazy"></div>` },
  { tag: 'Page, refusal', title: 'Refusal page', note: 'The same record without an availability time. It names the failed check and computes no charge.', href: 'refused/refusal.html', thumb: frame('refused/refusal.html', 720, 'Refusal page preview') },
  { tag: 'Text', title: 'Plain text', note: 'The same claim as plain text, written from the same view as the other four.', href: 'sample/claim.txt', thumb: '' },
];

const outputRows = outputs.map((o) => `<article class="row"><div class="media">${o.thumb}</div><div class="copy"><p class="tag">${o.tag}</p><h3>${o.title}</h3><p>${o.note}</p><p><a href="${o.href}">Open the ${o.title.toLowerCase()}</a></p></div></article>`).join('');
const variantRows = variantCards.map((v) => `<tr><th scope="row">${v.title}<span class="mono small">${esc(v.diff)}</span></th><td class="num">${esc(v.computed)}</td><td class="num">${esc(v.days)}</td><td class="small"><a href="records/${v.id}/worksheet.html">Worksheet</a> · <a href="records/${v.id}/dispute.html">Dispute</a> · <a href="records/${v.id}/claim.pdf">PDF</a></td></tr>`).join('');
const refusalRows = refusalCards.map((r) => `<li><a href="refusals/${r.id}.html" class="mono">${r.id}</a><span>${esc(r.what)}</span><span class="small">${esc(r.message)}</span></li>`).join('');
const recordJson = esc(JSON.stringify(A, null, 2));
const limitations = LIMITATIONS.map((l) => `<li>${esc(l)}</li>`).join('');
const section = (label: string, body: string, band = false) => `<section${band ? ' class="band"' : ''}><div class="wrap gutter"><h2>${label}</h2><div class="body">${body}</div></div></section>`;

writeFileSync(`${out}/index.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Detention Clock: what a container owes after free time</title>
<meta name="description" content="Detention Clock works out a container's extra-day charge, prices each charged day, compares it with the invoice, and refuses a record that leaves out a convention.">
<style>
:root{--navy:#0b2a3c;--on:#c9d6df;--band:#e9eef2;--accent:#ff5a1f;--ink:#111827;--muted:#4b5563;--rule:#d5dde3;--mono:ui-monospace,Menlo,Consolas,monospace}
*{box-sizing:border-box}
body{margin:0;font:16px/1.6 Arial,Helvetica,sans-serif;color:var(--ink);background:#fff}
a{color:var(--navy)}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
header{background:var(--navy);color:var(--on);padding:28px 0 64px}
.brand{display:flex;justify-content:space-between;font-size:14px;margin-bottom:72px}
.brand a{color:var(--on)}
.gutter{display:grid;grid-template-columns:168px minmax(0,1fr);gap:32px}
.gutter>h2{margin:0;font-size:13px;font-weight:400;color:var(--muted);padding-top:6px}
header .gutter>h2{color:var(--on)}
h1{margin:0 0 20px;font-size:48px;line-height:1.1;font-weight:300;color:#fff;max-width:720px}
.lede{max-width:640px;margin:0 0 40px}
.figs{display:flex;gap:56px;flex-wrap:wrap}
.figs small{display:block;font-size:13px;color:var(--on)}
.fig{display:block;font-size:72px;font-weight:300;color:#fff;line-height:1.05}
.var{display:block;font:22px var(--mono);color:var(--accent);padding-top:30px}
.notice{font-size:13px;margin:32px 0 0}
section{padding:64px 0}
section.band{background:var(--band)}
.body>p:first-child{margin-top:0}
.sub{color:var(--muted);max-width:640px;margin:0 0 32px}
.row{display:grid;grid-template-columns:240px minmax(0,1fr);gap:28px;padding:20px 0;border-top:1px solid var(--rule)}
.row:last-child{border-bottom:1px solid var(--rule)}
.band .row,.band li,.band table th,.band table td{border-color:#cfd8df}
.row h3{margin:0 0 4px;font-size:20px;font-weight:700}
.row p{margin:0 0 8px}
.tag{font:12px var(--mono);color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.thumb{position:relative;overflow:hidden;background:#fff;border:1px solid var(--rule);height:170px}
.thumb iframe{position:absolute;top:0;left:0;border:0;transform-origin:0 0;pointer-events:none;background:#fff}
.thumb.pdf{height:auto}
.thumb img{display:block;width:100%;height:auto}
table{width:100%;border-collapse:collapse}
th,td{text-align:left;padding:12px 8px 12px 0;border-top:1px solid #cfd8df;vertical-align:top;font-weight:400}
tbody tr:last-child>*{border-bottom:1px solid #cfd8df}
thead th{border-top:0;padding-bottom:4px}
th span{display:block}
.num{font-size:20px;font-weight:300;white-space:nowrap}
.mono{font-family:var(--mono)}
.small{font-size:13px;color:var(--muted)}
.refusals{list-style:none;margin:0;padding:0}
.refusals li{display:grid;grid-template-columns:290px 190px minmax(0,1fr);gap:16px;padding:12px 0;border-top:1px solid var(--rule);align-items:baseline}
.refusals li:last-child{border-bottom:1px solid var(--rule)}
.refusals .mono{font-size:13px}
pre{background:var(--navy);color:#fff;padding:20px;overflow:auto;font:13px/1.5 var(--mono);margin:0 0 24px;max-height:480px}
.steps{margin:0 0 24px;padding-left:20px}
.steps li{margin-bottom:10px}
footer{background:var(--navy);color:var(--on);padding:32px 0;font-size:14px}
footer a{color:#fff}
@media(max-width:820px){.gutter{grid-template-columns:minmax(0,1fr);gap:12px}.row{grid-template-columns:minmax(0,1fr);gap:12px}.refusals li{grid-template-columns:minmax(0,1fr);gap:2px}h1{font-size:36px}.fig{font-size:56px}.brand{margin-bottom:40px}}
@media(max-width:560px){.wrap{padding:0 20px}.figs{gap:28px}section{padding:44px 0}th span{word-break:break-word}thead{display:none}table,tbody,tr,th,td{display:block}tbody tr{padding:10px 0;border-top:1px solid #cfd8df}th,td{border:0;padding:2px 0}tbody tr:last-child>*{border-bottom:0}.num::after{content:'';}}
</style>
</head>
<body>
<header><div class="wrap">
<div class="brand"><span>Detention Clock</span><a href="https://github.com/etvjay/detention-clock">Source code and README on GitHub</a></div>
<div class="gutter"><h2>The claim</h2><div class="body">
<h1>What a container owes after free time, one charged day at a time.</h1>
<p class="lede">Give it one container record. It counts the charged days, prices each one by tier, and compares the total with the carrier's invoice. If the record leaves out a rule, it refuses and writes no claim. Every page below was written by the tool.</p>
<div class="figs">
<div><small>Computed charge</small><span class="fig">${computed}</span><small>${days} charged days after free time</small></div>
<div><small>Invoice: ${esc(invoice)}</small><span class="var">${esc(variance)}</span><small>Variance, billed minus computed</small></div>
</div>
<p class="notice">The carrier, container and invoice are invented (SYNTHETIC). This is not a real bill.</p>
</div></div>
</div></header>
${section('Outputs', `<p class="sub">One calculation feeds five files and the refusal page, so their numbers match. The previews are the real files.</p>${outputRows}`)}
${section('One field changed', `<p class="sub">Each row is the sample record with one field changed. The tool wrote all five outputs for each row.</p><table><thead><tr><th scope="col" class="small">Change</th><th scope="col" class="small">Computed</th><th scope="col" class="small">Charged days</th><th scope="col" class="small">Files</th></tr></thead><tbody>${variantRows}</tbody></table>`, true)}
${section('Refusals', `<p class="sub">A record that leaves out a convention, or contradicts itself, is refused. Nothing is guessed. Each row is the sample record with one thing broken, and the page the tool wrote for it.</p><ul class="refusals">${refusalRows}</ul>`)}
${section('The input', `<p class="sub">The whole input is one JSON record. Every convention is a field you must fill in.</p><pre>${recordJson}</pre><ol class="steps"><li>Eight guardrails check the record. If one fails, the tool writes <code>refusal.html</code> and exits with code 1.</li><li>The clock finds the first counting day, uses up the free days, and lists the charged days.</li><li>Tiers price the charged days in order. The invoice, if given, gives the variance.</li><li>One view of the claim feeds all five writers.</li></ol><p class="small">Built with Hyper Elements: <code>Page</code> for the worksheet, dispute and refusal pages, <code>Email</code> for the carrier note, <code>Document</code> for the PDF, one shared theme, and one custom block, <code>ProvenanceChip</code>.</p>`, true)}
${section('Limits', `<ul>${limitations}</ul>`)}
<footer><div class="wrap">
Source, README and checks: <a href="https://github.com/etvjay/detention-clock">GitHub</a>. The pages on this site load nothing from other sites. MIT licensed.
</div></footer>
<script>
(function(){
  function fit(){
    document.querySelectorAll('.thumb[data-w]').forEach(function(t){
      var f=t.querySelector('iframe');if(!f)return;
      f.style.transform='scale('+(t.clientWidth/Number(t.getAttribute('data-w')))+')';
    });
  }
  fit();addEventListener('resize',fit);addEventListener('load',fit);
})();
</script>
</body>
</html>
`);
console.log(`site: wrote ${out}/ (${variantCards.length} records, ${refusalCards.length} refusals)`);
