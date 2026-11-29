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
const hasPdfPreview = true;
copyFileSync(pdfPreview, `${out}/claim-pdf-page-1.png`);

const computed = claimLine('sample', 'Computed charge');
const days = claimLine('sample', 'Charged days');
const invoice = claimLine('sample', 'Invoice claim');
const variance = claimLine('sample', 'Variance').replace(' (billed minus computed)', '');

const frame = (src: string, w: number, h: number, title: string) =>
  `<div class="thumb" data-w="${w}" data-h="${h}"><iframe src="${src}" title="${esc(title)}" loading="lazy" tabindex="-1" width="${w}" height="${h}"></iframe></div>`;

const outputs: Array<{ tag: string; title: string; note: string; href: string; thumb: string }> = [
  { tag: 'PAGE · 720 PX', title: 'Worksheet', note: 'The claim checked line by line, with one row and one provenance line for each charged day.', href: 'sample/worksheet.html', thumb: frame('sample/worksheet.html', 720, 1000, 'Worksheet preview') },
  { tag: 'PAGE · 720 PX', title: 'Dispute notice', note: 'The variance is the headline, with computed and billed side by side and the conventions the claim rests on.', href: 'sample/dispute.html', thumb: frame('sample/dispute.html', 720, 1000, 'Dispute notice preview') },
  { tag: 'EMAIL · 600 PX', title: 'Carrier email', note: 'A note to the carrier\'s billing team. It asks them to confirm the conventions or name the one they applied.', href: 'sample/carrier-email.html', thumb: frame('sample/carrier-email.html', 600, 1000, 'Carrier email preview') },
  { tag: 'DOCUMENT · US LETTER PDF', title: 'Claim PDF', note: 'Every charged day is printed. A long claim runs over more than one page.', href: 'sample/claim.pdf', thumb: hasPdfPreview ? `<div class="thumb img"><img src="claim-pdf-page-1.png" alt="First page of the claim PDF" loading="lazy"></div>` : '' },
  { tag: 'PAGE · REFUSAL', title: 'Refusal page', note: 'The same record without an availability time. It names the failed check and computes no charge.', href: 'refused/refusal.html', thumb: frame('refused/refusal.html', 720, 760, 'Refusal page preview') },
  { tag: 'TEXT', title: 'Plain text', note: 'The same claim as plain text, written from the same view as the other four.', href: 'sample/claim.txt', thumb: '' },
];

const card = (o: (typeof outputs)[number]) => `<article class="card"><p class="tag">${o.tag}</p>${o.thumb}<h3>${o.title}</h3><p>${o.note}</p><a class="open" href="${o.href}">Open ${o.title.toLowerCase()}</a></article>`;
const heroThumbs = outputs.filter((o) => o.thumb !== '').slice(0, 4).map((o) => `<a class="hero-item" href="${o.href}" aria-label="Open ${o.title.toLowerCase()}">${o.thumb}</a>`).join('');
const variantHtml = variantCards.map((v) => `<article class="card"><p class="tag">ONE FIELD CHANGED</p><h3>${v.title}</h3><p class="mono small">${esc(v.diff)}</p><p class="big">${esc(v.computed)}</p><p class="small">${esc(v.days)} charged days. <a href="records/${v.id}/worksheet.html">Worksheet</a> · <a href="records/${v.id}/dispute.html">Dispute</a> · <a href="records/${v.id}/claim.pdf">PDF</a></p></article>`).join('');
const refusalHtmlList = refusalCards.map((r) => `<li><a href="refusals/${r.id}.html"><span class="mono">${r.id}</span></a><span class="what">${esc(r.what)}</span><span class="small">${esc(r.message)}</span></li>`).join('');
const recordJson = esc(JSON.stringify(A, null, 2));
const limitations = LIMITATIONS.map((l) => `<li>${esc(l)}</li>`).join('');

writeFileSync(`${out}/index.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Detention Clock: one container record, five outputs</title>
<meta name="description" content="Detention Clock works out a container's extra-day charge, prices each charged day, compares it with the invoice, and refuses a record that leaves out a convention.">
<style>
:root{--navy:#0b2a3c;--on:#c9d6df;--band:#e9eef2;--accent:#ff5a1f;--ink:#111827;--muted:#4b5563;--rule:#d5dde3;--mono:ui-monospace,Menlo,Consolas,monospace}
*{box-sizing:border-box}
body{margin:0;font:16px/1.55 Arial,Helvetica,sans-serif;color:var(--ink);background:#fff}
a{color:var(--navy)}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
header{background:var(--navy);color:var(--on);padding:28px 0 48px}
.brand{display:flex;justify-content:space-between;align-items:center;font-size:14px;letter-spacing:.08em;font-weight:700;margin-bottom:48px}
.brand a{color:var(--on);font-weight:400;letter-spacing:0}
h1{margin:0 0 16px;font-size:44px;line-height:1.1;font-weight:300;color:#fff;max-width:760px}
.lede{max-width:680px;margin:0 0 28px}
.figs{display:flex;gap:48px;flex-wrap:wrap;margin-bottom:8px}
.figs small{display:block;font-size:13px;color:var(--on)}
.fig{font-size:56px;font-weight:300;color:#fff;line-height:1.1}
.var{font:22px var(--mono);color:var(--accent);padding-top:22px;display:block}
.notice{font-size:13px;color:var(--on);margin:20px 0 0}
.hero-row{background:var(--band);padding:32px 0}
.hero-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;align-items:start}
.hero-item{display:block;text-decoration:none}
section{padding:56px 0}
section.band{background:var(--band)}
h2{margin:0 0 8px;font-size:28px;font-weight:300}
.sub{margin:0 0 28px;color:var(--muted);max-width:680px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.card{background:#fff;border:1px solid var(--rule);padding:16px;display:flex;flex-direction:column;gap:8px}
.card h3{margin:0;font-size:18px}
.card p{margin:0}
.tag{font:12px var(--mono);letter-spacing:.06em;color:var(--muted)}
.open{font-weight:700;margin-top:auto}
.thumb{position:relative;overflow:hidden;background:#fff;border:1px solid var(--rule);height:260px}
.thumb iframe{position:absolute;top:0;left:0;border:0;transform-origin:0 0;pointer-events:none;background:#fff}
.thumb.img{height:auto}
.thumb img{display:block;width:100%;height:auto}
.mono{font-family:var(--mono)}
.small{font-size:13px;color:var(--muted)}
.big{font-size:32px;font-weight:300}
.refusals{list-style:none;margin:0;padding:0}
.refusals li{display:grid;grid-template-columns:300px 220px 1fr;gap:16px;padding:12px 0;border-bottom:1px solid var(--rule);align-items:baseline}
.refusals .what{font-size:14px}
pre{background:var(--navy);color:#fff;padding:20px;overflow:auto;font:13px/1.5 var(--mono);margin:0;max-height:520px}
.two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px;align-items:start}
.two>div{min-width:0}
.steps{margin:0;padding-left:20px}
.steps li{margin-bottom:10px}
footer{background:var(--navy);color:var(--on);padding:32px 0;font-size:14px}
footer a{color:#fff}
@media(max-width:900px){.hero-grid{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:repeat(2,1fr)}.two{grid-template-columns:minmax(0,1fr)}.refusals li{grid-template-columns:1fr;gap:2px}}
@media(max-width:560px){h1{font-size:32px}.fig{font-size:44px}.hero-grid,.grid{grid-template-columns:1fr}.wrap{padding:0 20px}.figs{gap:24px}}
</style>
</head>
<body>
<header><div class="wrap">
<div class="brand"><span>DETENTION CLOCK</span><a href="https://github.com/etvjay/detention-clock">Source code and README on GitHub</a></div>
<h1>One container record. Five outputs. A refusal when the record is incomplete.</h1>
<p class="lede">Detention Clock works out the extra-day charge for one container, prices each charged day by tier, and compares the total with the carrier's invoice. It writes five files from one calculation. Every page below was written by the tool.</p>
<div class="figs">
<div><small>Computed charge</small><span class="fig">${computed}</span><small>${days} charged days after free time</small></div>
<div><small>Invoice: ${esc(invoice)}</small><span class="var">${esc(variance)}</span><small>Variance, billed minus computed</small></div>
</div>
<p class="notice">THE CARRIER, CONTAINER AND INVOICE ARE INVENTED (SYNTHETIC). THIS IS NOT A REAL BILL.</p>
</div></header>

<div class="hero-row"><div class="wrap"><div class="hero-grid">${heroThumbs}</div></div></div>

<section><div class="wrap">
<h2>Five outputs from one record</h2>
<p class="sub">All five read the same calculation, so their numbers match. Open any of them. The previews are the real files.</p>
<div class="grid">${outputs.map(card).join('')}</div>
</div></section>

<section class="band"><div class="wrap">
<h2>Change one field, and every number follows</h2>
<p class="sub">Each card is the sample record with one field changed. The tool wrote all five outputs for each. The change is shown exactly as it differs from the sample record.</p>
<div class="grid">${variantHtml}</div>
</div></section>

<section><div class="wrap">
<h2>Break the record eight ways, get eight refusals</h2>
<p class="sub">A record that leaves out a convention, or contradicts itself, is refused. Nothing is guessed and no claim is written. Each row below is the sample record with one thing broken, and the page the tool wrote for it.</p>
<ul class="refusals">${refusalHtmlList}</ul>
</div></section>

<section class="band"><div class="wrap">
<h2>How it works</h2>
<div class="two">
<div>
<p class="sub">This is the whole input: one JSON record. Every convention is a field you must fill in. The tool guesses none of them.</p>
<pre>${recordJson}</pre>
</div>
<div>
<ol class="steps">
<li>The record is checked against eight guardrails. If any fails, the tool writes <code>refusal.html</code> and stops with exit code 1.</li>
<li>The clock finds the first counting day, uses up the free days, and lists the charged days.</li>
<li>Tiers price the charged days in order. The invoice, if given, gives the variance.</li>
<li>One view of the claim feeds all five writers.</li>
</ol>
<p class="small">Built with Hyper Elements: <code>Page</code> for the worksheet, dispute and refusal pages, <code>Email</code> for the carrier note, <code>Document</code> for the PDF, one shared theme, and one custom block, <code>ProvenanceChip</code>.</p>
<h3>Limits</h3>
<ul>${limitations}</ul>
</div>
</div>
</div></section>

<footer><div class="wrap">
Source, README and the checks are on <a href="https://github.com/etvjay/detention-clock">GitHub</a>. The pages on this site load nothing from other sites. MIT licensed.
</div></footer>

<script>
(function(){
  function fit(){
    document.querySelectorAll('.thumb[data-w]').forEach(function(t){
      var f=t.querySelector('iframe');if(!f)return;
      var s=t.clientWidth/Number(t.getAttribute('data-w'));
      f.style.transform='scale('+s+')';
    });
  }
  fit();addEventListener('resize',fit);addEventListener('load',fit);
})();
</script>
</body>
</html>
`);
console.log(`site: wrote ${out}/ (${variantCards.length} records, ${refusalCards.length} refusals, pdf preview ${hasPdfPreview ? 'yes' : 'no'})`);
