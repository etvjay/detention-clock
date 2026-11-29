import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { canonicalOf, loadCanonical } from '../src/load';
import { pdfWriter } from '../src/pdf/claimPdf';
import type { CanonicalView } from '../src/render/viewModel';

// Text is read with pdfjs-dist (a dev dependency). Whitespace is collapsed, so wrapped lines still match.
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

interface Extracted {
  pageCount: number;
  pageSizes: Array<[number, number]>;
  text: string;
  items: Array<{ str: string; height: number }>;
}

async function extract(bytes: Uint8Array): Promise<Extracted> {
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const items: Array<{ str: string; height: number }> = [];
  const pageSizes: Array<[number, number]> = [];
  const pageTexts: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const box = page.view;
    pageSizes.push([box[2] - box[0], box[3] - box[1]]);
    const content = await page.getTextContent();
    let pageText = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      items.push({ str: item.str, height: item.height });
      pageText += item.str + (item.hasEOL ? '\n' : ' ');
    }
    pageTexts.push(pageText);
  }
  return { pageCount: doc.numPages, pageSizes, text: norm(pageTexts.join(' ')), items };
}

async function render(view: CanonicalView): Promise<Uint8Array> {
  const file = await pdfWriter(view);
  assert.equal(file.name, 'claim.pdf');
  assert.ok(file.content instanceof Uint8Array, 'pdf content is bytes');
  return file.content;
}

function assertStates(text: string, view: CanonicalView) {
  assert.ok(text.includes(norm(view.computedLabel)), `computed label ${view.computedLabel}`);
  assert.match(text, new RegExp(`Charged days:? ${view.chargeableDays}\\b`));
  for (const part of [view.container, view.carrier, view.startLabel, view.returnLabel, view.freeLabel, view.holidaysLabel]) {
    assert.ok(text.includes(norm(part)), `convention or identity: ${part}`);
  }
  for (const limitation of view.limitations) {
    assert.ok(text.includes(norm(limitation)), `limitation: ${limitation}`);
  }
}

const fixtureA = (): CanonicalView => loadCanonical('fixtures/records/A.json');

test('the bytes start with %PDF- and the writer names the file claim.pdf', async () => {
  const bytes = await render(fixtureA());
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString('latin1'), '%PDF-');
});

test('the document has one or two US Letter pages', async () => {
  const doc = await extract(await render(fixtureA()));
  assert.ok(doc.pageCount >= 1, 'at least one page');
  assert.ok(doc.pageCount <= 2, `at most two pages, got ${doc.pageCount}`);
  for (const size of doc.pageSizes) assert.deepEqual(size, [612, 792]);
});

test('fixture A: the extracted text states the computed label, charged days, conventions, variance and limitations', async () => {
  const view = fixtureA();
  const doc = await extract(await render(view));
  assert.equal(view.computedLabel, '$810.00');
  assertStates(doc.text, view);
  assert.ok(view.invoice && view.invoice.varianceLabel, 'fixture A has a variance');
  assert.ok(doc.text.includes(norm(view.invoice!.varianceLabel!)), `variance label ${view.invoice!.varianceLabel}`);
});

test('fixture A: the computed label is the largest figure on the page', async () => {
  const view = fixtureA();
  const doc = await extract(await render(view));
  const hero = doc.items.find((item) => item.str.trim() === view.computedLabel);
  assert.ok(hero, 'the computed label is one text item');
  for (const item of doc.items) {
    if (item !== hero) assert.ok(item.height < hero.height, `"${item.str}" (${item.height}) is not smaller than the hero (${hero.height})`);
  }
});

test('without an invoice: no variance line, and the computed label and limitations still appear', async () => {
  const record = JSON.parse(readFileSync('fixtures/records/A.json', 'utf8'));
  delete record.invoice;
  const view = canonicalOf(record);
  assert.equal(view.invoice, null);
  const doc = await extract(await render(view));
  assert.ok(!/Variance/.test(doc.text), 'no variance line');
  assertStates(doc.text, view);
});

/** Each page's text and text positions, read with pdfjs-dist. */
interface PageText {
  text: string;
  height: number;
  items: Array<{ str: string; y: number; height: number }>;
}

async function extractPages(bytes: Uint8Array): Promise<PageText[]> {
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items = content.items
      .filter((item) => 'str' in item && item.str.trim() !== '')
      .map((item) => ({ str: (item as { str: string }).str, y: (item as { transform: number[] }).transform[5], height: (item as { height: number }).height }));
    pages.push({ text: norm(items.map((item) => item.str).join(' ')), height: page.view[3] - page.view[1], items });
  }
  return pages;
}

/** Fixture A moved to an 82-day stay, so the charge runs over several pages. */
const longView = (): CanonicalView => {
  const record = JSON.parse(readFileSync('fixtures/records/A.json', 'utf8'));
  record.availableAt = '2026-06-01T08:00';
  record.gateOutAt = '2026-06-03T10:30';
  record.returnedAt = '2026-09-30T16:00';
  record.holidays = ['2026-07-03', '2026-07-04', '2026-09-07'];
  record.invoice = { billedDays: 130, billedAmount: 20000, currency: 'USD' };
  return canonicalOf(record);
};

test('a claim with 82 charged days runs over several pages, and every charged day is printed', async () => {
  const view = longView();
  assert.equal(view.chargeableDays, 82);
  const pages = await extractPages(await render(view));
  assert.ok(pages.length > 1, `${pages.length} page: the days past the first page would be cut off`);
  for (const day of view.chargedDays) {
    assert.ok(pages.some((page) => page.text.includes(norm(day.label))), `day ${day.ordinal}, ${day.label}, is on no page`);
  }
});

test('a long claim keeps every text item on its page, and no body text sits on the footer line', async () => {
  assertOnPages(await extractPages(await render(longView())));
});

test('a long claim numbers each page, Page k of N, and repeats the Amount column on each continued page', async () => {
  const pages = await extractPages(await render(longView()));
  assert.ok(pages.length > 1, `${pages.length} page`);
  pages.forEach((page, i) => {
    assert.ok(page.text.includes(`Page ${i + 1} of ${pages.length}`), `page ${i + 1} footer`);
  });
  for (const page of pages.slice(1)) {
    assert.ok(page.text.includes('Amount'), 'a continued page repeats the column headings');
  }
});

test('a long claim prints the limitations on the last page only', async () => {
  const view = longView();
  const pages = await extractPages(await render(view));
  const last = pages[pages.length - 1];
  assert.ok(last.text.includes('Limitations'), 'the last page has the limitations heading');
  for (const limitation of view.limitations) {
    assert.ok(last.text.includes(norm(limitation)), `limitation on the last page: ${limitation.slice(0, 40)}`);
  }
  for (const page of pages.slice(0, -1)) {
    assert.ok(!page.text.includes('Limitations'), 'no earlier page has the limitations');
  }
});
/** Every text item sits on its page, and no body text sits on the footer line. */
function assertOnPages(pages: PageText[]) {
  pages.forEach((page, i) => {
    const footer = page.items.find((item) => item.str.startsWith('Page'));
    assert.ok(footer, `page ${i + 1} has a footer`);
    const footerLine = page.items.filter((item) => Math.abs(item.y - footer.y) < 1);
    for (const item of page.items) {
      assert.ok(item.y >= 0 && item.y + item.height <= page.height, `page ${i + 1}: "${item.str}" is off the page`);
      if (!footerLine.includes(item)) {
        assert.ok(item.y > footer.y + footer.height, `page ${i + 1}: "${item.str}" sits on the footer line`);
      }
    }
  });
}

/** A stay with exactly `days` charged days: calendar basis, four free days from June 1, no holidays. */
const stay = (days: number): CanonicalView => {
  const record = JSON.parse(readFileSync('fixtures/records/A.json', 'utf8'));
  record.freeBasis = 'calendar';
  record.chargeBasis = 'calendar';
  delete record.holidays;
  delete record.invoice;
  record.availableAt = '2026-06-01T08:00';
  record.gateOutAt = '2026-06-02T10:30';
  record.returnedAt = `${new Date(Date.UTC(2026, 5, 4 + days)).toISOString().slice(0, 10)}T16:00`;
  return canonicalOf(record);
};

test('the page breaks fall where the layout expects: every day printed and nothing on the footer line', async () => {
  for (const days of [16, 17, 42, 43]) {
    const view = stay(days);
    assert.equal(view.chargeableDays, days, `a stay of ${days} charged days`);
    const pages = await extractPages(await render(view));
    for (const day of view.chargedDays) {
      assert.ok(pages.some((page) => page.text.includes(norm(day.label))), `${days} days: ${day.label} is on no page`);
    }
    assertOnPages(pages);
  }
});

test('a long carrier name and twelve holidays still leave every day and the footer on its page', async () => {
  const record = JSON.parse(readFileSync('fixtures/records/A.json', 'utf8'));
  record.availableAt = '2026-06-01T08:00';
  record.gateOutAt = '2026-06-03T10:30';
  record.returnedAt = '2026-09-30T16:00';
  record.invoice = { billedDays: 130, billedAmount: 20000, currency: 'USD' };
  record.carrier = `Synthetic Lines (SYNTHETIC) ${'Long Carrier Name '.repeat(6).trim()}`;
  record.holidays = ['2026-06-19', '2026-07-03', '2026-07-04', '2026-07-17', '2026-07-31', '2026-08-14', '2026-08-21', '2026-08-28', '2026-09-04', '2026-09-07', '2026-09-11', '2026-09-18'];
  const view = canonicalOf(record);
  const pages = await extractPages(await render(view));
  for (const day of view.chargedDays) {
    assert.ok(pages.some((page) => page.text.includes(norm(day.label))), `${day.label} is on no page`);
  }
  assertOnPages(pages);
});

test('rendering twice in one process gives the same bytes', async () => {
  const view = fixtureA();
  const first = await render(view);
  const second = await render(view);
  assert.deepEqual(Buffer.from(first), Buffer.from(second));
});

test('two renders have the same page count, page sizes and extracted text', async () => {
  const view = fixtureA();
  const first = await extract(await render(view));
  const second = await extract(await render(view));
  assert.equal(first.pageCount, second.pageCount);
  assert.deepEqual(first.pageSizes, second.pageSizes);
  assert.equal(first.text, second.text);
});
