import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { computeCharge, dayNumber, isoDate, weekday } from '../src/engine/clock';
import { refusalsFor, guardrails } from '../src/guardrails/registry';
import type { DetentionRecord } from '../src/model/DetentionRecord';
import { refusalHtml, refusalViewOf } from '../src/render/refusal';
import { dateLabel, LIMITATIONS, money } from '../src/render/viewModel';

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

function stripOf(rec: DetentionRecord, light: boolean, compact: boolean): string {
  const c = computeCharge(rec);
  const holidays = new Set(rec.holidays ?? []);
  const charged = new Map(c.chargeDays.map((d) => [d.date, d]));
  const firstCount = dayNumber(c.firstCountingDay);
  const end = dayNumber(c.windowEnd);
  const lastFree = c.lastFreeDay === null ? null : dayNumber(c.lastFreeDay);
  const cells: string[] = [];
  for (let d = dayNumber(c.startDate); d <= dayNumber(rec.returnedAt.slice(0, 10)); d++) {
    const iso = isoDate(d);
    const wd = weekday(d);
    const basis = lastFree !== null && d > lastFree ? rec.chargeBasis : rec.freeBasis;
    const hit = charged.get(iso);
    let kind: string;
    let words: string;
    if (hit) { kind = 'charged'; words = `charged day ${hit.ordinal}, ${money(hit.cents, rec.currency)}`; }
    else if (d < firstCount) { kind = 'skip'; words = 'before the first counting day'; }
    else if (d > end) { kind = 'skip'; words = 'return day, not counted'; }
    else if (basis === 'working' && (wd === 0 || wd === 6 || holidays.has(iso))) { kind = 'skip'; words = wd === 0 || wd === 6 ? 'weekend, not counted' : 'listed holiday, not counted'; }
    else { kind = 'free'; words = 'free day'; }
    const [, m, day] = iso.split('-').map(Number);
    cells.push(`<li class="d ${kind}" title="${esc(`${dateLabel(iso)}: ${words}`)}"><span class="w">${'SMTWTFS'[wd]}</span><span class="n">${day === 1 || cells.length === 0 ? `${MONTHS[m - 1]} ${day}` : day}</span><span class="a">${hit ? money(hit.cents, rec.currency).replace('.00', '') : ''}</span></li>`);
  }
  return `<ol style="--n:${cells.length}" class="strip${light ? ' light' : ''}${compact ? ' compact' : ''}" aria-label="Days from the start to the return">${cells.join('')}</ol>`;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const frame = (src: string, w: number, title: string) =>
  `<div class="thumb" data-w="${w}"><iframe src="${src}" title="${esc(title)}" loading="lazy" tabindex="-1" width="${w}" height="1300"></iframe></div>`;

const outputs: Array<{ title: string; note: string; href: string; thumb: string }> = [
  { title: 'Worksheet', note: 'The claim checked line by line: one row for each charged day, with the tier that priced it.', href: 'sample/worksheet.html', thumb: frame('sample/worksheet.html', 720, 'Worksheet preview') },
  { title: 'Dispute notice', note: 'The variance leads. Computed and billed sit side by side, with the conventions the claim rests on.', href: 'sample/dispute.html', thumb: frame('sample/dispute.html', 720, 'Dispute notice preview') },
  { title: 'Carrier email', note: 'A note for the carrier\'s billing team. It asks them to confirm the conventions or name the one they applied.', href: 'sample/carrier-email.html', thumb: frame('sample/carrier-email.html', 600, 'Carrier email preview') },
  { title: 'Claim PDF', note: 'Every charged day is printed. A long claim runs over more than one page.', href: 'sample/claim.pdf', thumb: `<div class="thumb pdf"><img src="claim-pdf-page-1.png" alt="First page of the claim PDF" loading="lazy"></div>` },
  { title: 'Refusal page', note: 'The same record without an availability time. It names the failed check and computes no charge.', href: 'refused/refusal.html', thumb: frame('refused/refusal.html', 720, 'Refusal page preview').replace('class="thumb"', 'class="thumb short"') },
];

const features = outputs.map((o, i) => `<article class="feat${i % 2 ? ' flip' : ''}"><div class="fm">${o.thumb}</div><div class="ft"><h3>${o.title}</h3><p>${o.note}</p><p><a class="go" href="${o.href}">Open the ${o.title.toLowerCase()}</a></p></div></article>`).join('');
const variantRows = variantCards.map((v) => {
  const rec = JSON.parse(readFileSync(`fixtures/records/edges/${v.id}.json`, 'utf8')) as DetentionRecord;
  return `<article class="var-row"><div class="vt"><h3>${v.title}</h3><p class="mono small">${esc(v.diff)}</p><p class="small"><a href="records/${v.id}/worksheet.html">Worksheet</a> · <a href="records/${v.id}/dispute.html">Dispute</a> · <a href="records/${v.id}/claim.pdf">PDF</a></p></div><div class="vs">${stripOf(rec, true, true)}${v.days === '0' ? '<p class="small cap">Returned before free time ran out, so no day is charged.</p>' : ''}</div><div class="vn"><span class="fig2">${esc(v.computed)}</span><span class="small">${esc(v.days)} charged days</span></div></article>`;
}).join('');
const refusalRows = refusalCards.map((r) => `<li><a href="refusals/${r.id}.html" class="mono">${r.id}</a><span>${esc(r.what)}</span><span class="small">${esc(r.message)}</span></li>`).join('');
const recordJson = esc(JSON.stringify(A, null, 2));
const limitations = LIMITATIONS.map((l) => `<li>${esc(l)}</li>`).join('');
const billed = invoice.split(', ')[1];
const sec = (label: string, head: string, aside: string, body: string, band = false) =>
  `<section${band ? ' class="band"' : ''}><div class="wrap"><div class="sec"><p class="lab">${label}</p><h2>${head}</h2><p class="aside">${aside}</p></div>${body}</div></section>`;

writeFileSync(`${out}/index.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Detention Clock</title>
<meta name="description" content="Detention Clock works out a container's extra-day charge, prices each charged day, compares it with the invoice, and refuses a record that leaves out a convention.">
<style>
:root{--navy:#0b2a3c;--on:#c9d6df;--band:#e9eef2;--accent:#ff5a1f;--ink:#111827;--muted:#4b5563;--rule:#cfd8df;--mono:ui-monospace,Menlo,Consolas,monospace;--sans:"Helvetica Neue",Helvetica,Arial,sans-serif}
*{box-sizing:border-box}
body{margin:0;font:16px/1.6 var(--sans);color:var(--ink);background:#fff;-webkit-font-smoothing:antialiased}
a{color:inherit}
.wrap{max-width:1160px;margin:0 auto;padding:0 32px}
header{background:var(--navy);color:var(--on);padding:24px 0 72px}
.brand{display:flex;justify-content:space-between;font-size:14px;margin-bottom:96px}
.brand b{color:#fff;font-weight:700;letter-spacing:-.01em}
.brand a{color:var(--on)}
h1,h2,h3{font-weight:400;letter-spacing:-.025em;margin:0}
h1{font-size:clamp(40px,6vw,76px);line-height:1.04;color:#fff;max-width:900px}
h1 em{font-style:normal;color:var(--accent)}
.hero-sub{max-width:560px;margin:28px 0 56px;font-size:17px}
.legend{display:flex;gap:24px;flex-wrap:wrap;font-size:13px;margin:16px 0 0}
.legend span::before{content:"";display:inline-block;width:12px;height:12px;margin-right:8px;vertical-align:-1px;border:1px solid var(--on)}
.legend .c::before{background:var(--accent);border-color:var(--accent)}
.legend .s::before{background:repeating-linear-gradient(135deg,transparent 0 3px,rgba(201,214,223,.5) 3px 4px)}
.notice{font-size:13px;margin:40px 0 0}
.strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(54px,1fr));gap:4px;list-style:none;padding:0;margin:0}
.d{height:104px;border:1px solid rgba(201,214,223,.4);padding:8px;display:flex;flex-direction:column;justify-content:space-between;font-size:13px;color:var(--on)}
.d .n{color:#fff;font-size:15px}
.d.charged{background:var(--accent);border-color:var(--accent);color:var(--navy)}
.d.charged .n{color:var(--navy);font-weight:700}
.d.skip{border-color:rgba(201,214,223,.2);background:repeating-linear-gradient(135deg,transparent 0 5px,rgba(201,214,223,.16) 5px 6px);color:#8fa3b1}
.d.skip .n{color:#8fa3b1}
.strip.compact{grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:3px}
.strip.compact .d{height:34px;min-width:0;padding:0;flex-direction:row;align-items:center;justify-content:center}
.strip.compact .w,.strip.compact .a,.strip.compact .n{display:none}
.strip.light .d{border-color:#aebbc4;color:var(--ink)}
.strip.light .d.skip{background:repeating-linear-gradient(135deg,transparent 0 5px,rgba(11,42,60,.14) 5px 6px);border-color:#c5d0d7}
.strip.light .d.charged{background:var(--accent);border-color:var(--accent)}
section{padding:112px 0}
section.band{background:var(--band)}
.sec{display:grid;grid-template-columns:140px minmax(0,5fr) minmax(0,3fr);gap:32px;align-items:start;margin-bottom:64px}
.lab{margin:6px 0 0;font-size:13px;color:var(--muted)}
h2{font-size:clamp(32px,4vw,52px);line-height:1.08}
.aside{margin:8px 0 0;font-size:14px;color:var(--muted)}
.feat{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px;align-items:start;margin-left:172px;margin-bottom:72px}
.feat.flip{margin-left:172px}
.feat.flip .fm{order:2;margin-top:72px}
.feat.flip .ft{order:1;margin-top:0}
.feat .ft{padding-top:8px}
.feat h3{font-size:32px;line-height:1.1;margin-bottom:12px}
.feat p{margin:0 0 12px;font-size:15px;color:var(--muted)}
.go{color:var(--ink);font-weight:700;text-decoration:none;border-bottom:2px solid var(--accent)}
.go:hover{background:var(--accent);color:var(--navy)}
.thumb{position:relative;overflow:hidden;background:#fff;border:1px solid var(--rule);aspect-ratio:4/5;box-shadow:0 1px 2px rgba(11,42,60,.08)}
.thumb.short{aspect-ratio:3/2}
.thumb iframe{position:absolute;top:0;left:0;border:0;transform-origin:0 0;transform:scale(.58);pointer-events:none;background:#fff}
.thumb.pdf img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}
.var-row{display:grid;grid-template-columns:240px minmax(0,1fr) 190px;gap:32px;align-items:center;padding:24px 0;border-top:1px solid #b9c5cd;margin-left:172px}
.var-row:last-child{border-bottom:1px solid #b9c5cd}
.cap{margin:8px 0 0}
.var-row h3{font-size:20px;margin-bottom:4px;letter-spacing:-.01em}
.var-row p{margin:0 0 4px}
.vn{text-align:right;display:flex;flex-direction:column}
.fig2{font-size:32px;font-weight:300;letter-spacing:-.02em}
.mono{font-family:var(--mono)}
.small{font-size:13px;color:var(--muted)}
.refusals{list-style:none;margin:0 0 0 172px;padding:0}
.refusals li{display:grid;grid-template-columns:290px 200px minmax(0,1fr);gap:16px;padding:14px 0;border-top:1px solid var(--rule);align-items:baseline}
.refusals li:last-child{border-bottom:1px solid var(--rule)}
.refusals .mono{font-size:13px}
.input{margin-left:172px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px;align-items:start}
pre{background:var(--navy);color:#fff;padding:24px;overflow:auto;font:13px/1.55 var(--mono);margin:0;max-height:560px}
.steps{margin:0;padding-left:20px}
.steps li{margin-bottom:12px}
.lim{margin-left:172px;max-width:680px}
.lim li{margin-bottom:10px}
footer{background:var(--navy);color:var(--on);padding:40px 0;font-size:14px}
footer a{color:#fff}
@media(max-width:900px){.sec,.feat,.feat.flip,.var-row,.input{grid-template-columns:minmax(0,1fr);margin-left:0;gap:16px}.refusals,.lim{margin-left:0}.feat.flip .fm{order:0;margin-top:0}.feat.flip .ft{order:0}.refusals li{grid-template-columns:minmax(0,1fr);gap:2px}.vn{text-align:left}section{padding:72px 0}.brand{margin-bottom:56px}}
@media(max-width:560px){.wrap{padding:0 20px}.d{height:84px;padding:6px}}
</style>
</head>
<body>
<header><div class="wrap">
<div class="brand"><b>Detention Clock</b><a href="https://github.com/etvjay/detention-clock">Source code and README on GitHub</a></div>
<h1>The invoice bills ${esc(billed)}. The record supports <em>${computed}</em>.</h1>
<p class="hero-sub">${days} charged days, priced one at a time. The invoice bills ${esc(invoice)}, which is ${esc(variance)} more. Below is the sample record's calendar, drawn from the tool's own count.</p>
${stripOf(A as unknown as DetentionRecord, false, false)}
<p class="legend"><span>Free day</span><span class="s">Weekend or listed holiday</span><span class="c">Charged day</span></p>
<p class="notice">The carrier, container and invoice are invented (SYNTHETIC). This is not a real bill.</p>
</div></header>
${sec('Outputs', 'One calculation. Five files that agree.', 'Each preview is the real file the tool wrote for the sample record.', features)}
${sec('One field changed', 'Move one field and the days move.', 'Each row is the sample record with one field changed. The strip is the tool\'s count for that record.', variantRows, true)}
${sec('Refusals', 'Eight ways to be refused.', 'A record that leaves out a convention, or contradicts itself, gets a refusal page and no number.', `<ul class="refusals">${refusalRows}</ul>`)}
${sec('The input', 'The whole input is one record.', 'Every convention is a field you must fill in. The tool guesses none of them.', `<div class="input"><pre>${recordJson}</pre><div><ol class="steps"><li>Eight guardrails check the record. If one fails, the tool writes <code>refusal.html</code> and exits with code 1.</li><li>The clock finds the first counting day, uses up the free days, and lists the charged days.</li><li>Tiers price the charged days in order. The invoice, if given, gives the variance.</li><li>One view of the claim feeds all five writers.</li></ol><p class="small">Built with Hyper Elements: <code>Page</code> for the worksheet, dispute and refusal pages, <code>Email</code> for the carrier note, <code>Document</code> for the PDF, one shared theme, and one custom block, <code>ProvenanceChip</code>.</p></div></div>`, true)}
${sec('Limits', 'What it does not do.', 'These four limits are printed in every claim.', `<ul class="lim">${limitations}</ul>`)}
<footer><div class="wrap">Source, README and checks: <a href="https://github.com/etvjay/detention-clock">GitHub</a>. The pages on this site load nothing from other sites. MIT licensed.</div></footer>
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
