# Detention Clock

One container detention record in, one per-diem claim out. The clock computes the charge from the conventions the record declares, prices each charged day by tier, and compares the result with the carrier's invoice.

One record writes five files: `claim.txt`, `worksheet.html`, `carrier-email.html`, `dispute.html`, and `claim.pdf`. All five are built from one view of the claim, so their numbers agree.

The carrier, container, and invoice in `fixtures/` are invented. The sample numbers below come from fixture A.

![Dispute page for the synthetic fixture, with the variance in the headline](docs/img/dispute-desktop.png)

## What you can check

- **Same record, same bytes.** `npm run golden:check` compares the outputs of seven fixture records with committed hashes. The determinism test renders fixture A in UTC and in `Pacific/Kiritimati` and compares the bytes.
- **No network, no model.** Nothing under `src/`, `scripts/`, or `app/` makes a network call. No model runs in the render path: every number comes from the clock and the tier code.
- **Refusal, not a guess.** A record that leaves out a convention it needs is refused. The CLI prints each failed check, writes `refusal.html` naming them, exits 1, and writes no claim files. Eight checks do this, each with a red test and a green test in `tests/guardrails.test.ts`.

## Run it

Tested on Node 20.19, 20.20, 22.23, and 24.22 (Linux x64). CI runs the checks on Node 20, 22, and 24.

```sh
npm ci
npm run demo         # writes five files to dist/ from fixtures/records/A.json
npm run refuse-demo  # refuses fixtures/records/B.json: writes dist/refused/refusal.html; passes only on exit 1 with that page
npm run check        # typecheck, tests, demo, and refusal demo
```

`npm run demo` ends with `charged 7 days, computed $810.00`. To run your own record:

```sh
npx tsx src/cli.ts path/to/record.json --out out
```

Exit codes: 0 when the five files are written, 1 when the record is refused (only `refusal.html` is written), 2 for bad usage.

## Sample result

Synthetic fixture A: availability start Dec 2 08:00 Pacific, return Dec 17 16:00, one holiday (Dec 9), four free working days, and tiers of $90 for charged days 1 to 5 and $180 after that.

| | Days | Amount |
|---|---:|---:|
| Computed | 7 | $810.00 |
| Invoice | 9 | $1,260.00 |
| Variance, billed minus computed | +2 | +$450.00 |

The invoice bills $1,260.00 for 9 days. The record supports $810.00 for 7 days. The claim disputes the $450.00 difference.

![Worksheet for the synthetic fixture: the computed charge, the invoice, and the day ledger](docs/img/worksheet-desktop.png)

## Demo

![Demo: one run, the variance, a tier cap change, and a refusal](docs/img/claim-demo.gif)

## Record format

Fixture A (`fixtures/records/A.json`) is a complete example:

```json
{
  "container": "TESU1234567",
  "carrier": "Synthetic Lines (SYNTHETIC)",
  "currency": "USD",
  "timezone": "America/Los_Angeles",
  "startConvention": "availability",
  "availableAt": "2026-12-02T08:00",
  "startDay": "counts",
  "gateOutAt": "2026-12-03T10:30",
  "returnedAt": "2026-12-17T16:00",
  "returnDay": "counts",
  "freeDays": 4,
  "freeBasis": "working",
  "chargeBasis": "working",
  "holidays": ["2026-12-09"],
  "tiers": [
    { "upTo": 5, "rate": 90 },
    { "upTo": null, "rate": 180 }
  ],
  "invoice": { "billedDays": 9, "billedAmount": 1260, "currency": "USD" }
}
```

Every convention is required. Nothing defaults.

- `startConvention`: `discharge` (the start is `dischargedAt`) or `availability` (the start is `availableAt`).
- `startDay`: `counts` (the start date is day 1) or `next` (day 1 is the day after).
- `returnDay`: `counts` or `excluded`.
- `freeBasis` and `chargeBasis`: `calendar` or `working`.
- `timezone`: an IANA zone. Times are local, written `YYYY-MM-DDTHH:mm`, and read in that zone.
- `currency`: 3 uppercase letters, the ISO 4217 shape. The code is not checked against the standard's list.
- `container`: 4 letters and 7 digits, the ISO 6346 shape. The check digit is not verified.
- `freeDays`: a whole number, zero or more.
- `holidays`: `YYYY-MM-DD` dates. Required when either basis is `working`. `[]` is allowed.
- `tiers`: one or more `{ "upTo", "rate" }` entries. `upTo` is the last charged day the tier prices, inclusive. Caps are whole numbers that rise from tier to tier. Only the last tier may be open (`"upTo": null`). Rates are above zero.
- `carrier`, `invoice`, `gateOutAt`: optional. The invoice gives the variance. The gate-out time is shown for provenance only.

## How the charge is computed

1. The first counting day is the start date, or the day after when `startDay` is `next`.
2. Free days are used up in order on the free-time basis.
3. Charged days are the days after the last free day, up to and including the return, that count on the charge basis. The return day is left out when `returnDay` is `excluded`.
4. With zero free days, charging starts on the first counting day.
5. Tiers price charged days in order. Each cap is inclusive.
6. Variance is billed minus computed, in days and in money. When the invoice currency differs from the record's, no variance is stated, and the worksheet says why.

On a working basis, weekends are Saturday and Sunday, and holidays are only the dates the record lists.

## Refusals

When a check fails, the CLI prints `REFUSED [id] reason` for each failing check and writes `refusal.html`. The page lists each failed check with its reason, shows the container and carrier as the record gives them, and states that no charge is computed. No claim file is written.

![Refusal page for fixture B: one failed check, its reason, and no charge](docs/img/refusal-desktop.png)

| ID | What it refuses |
|---|---|
| `start-timestamp-missing` | no start time for the declared convention |
| `timestamps-malformed-or-out-of-order` | a time not written `YYYY-MM-DDTHH:mm`, or a start after the return |
| `tier-caps-invalid` | caps that are not whole numbers rising from tier to tier, an open tier that is not last, or a rate that is not above zero |
| `holidays-missing-for-working-basis` | a working basis with no `holidays` field |
| `timezone-missing-or-invalid` | no timezone, or one that is not an IANA zone |
| `day-counts-invalid` | negative or fractional free days, or an invoice with no `billedDays` or negative ones |
| `convention-undeclared` | a missing or unknown convention, a currency that is not 3 uppercase letters, or a record that is not a JSON object |
| `container-number-shape` | a container number that is not 4 letters and 7 digits |

A file that is not JSON is refused as `record-json`, and the page is still written.

## Limitations

- Combined per-diem window: one allowance covers terminal and equipment time. Carriers that bill demurrage and detention separately may compute a different number. We compute one window, and we refuse a record that doesn't declare its own conventions.
- Weekends are Saturday and Sunday. Holidays are only the dates the record lists; none are looked up.
- Gate-out is shown for provenance only and does not change the window.
- Federal billing and dispute rules (46 CFR 541.6 and 541.8) are not modeled. This is not legal advice.

## Checks

- `npm run check` runs the typecheck, the test suite, the demo, and the refusal demo.
- `npm run golden:check` compares the exit code and the output hashes of seven fixture records with `fixtures/golden`: the demo record, the refusal record, and five edge variants. After an intended change to an output, run `npm run golden` and commit the new hashes.
- The committed hashes match on Node 20.19, 20.20, 22.23, and 24.22 on Linux x64. Only `claim.pdf` depends on Node's zlib, which sets its compressed bytes. If a later Node release changes zlib, `golden:check` fails on `claim.pdf` alone. Regenerate that hash only after confirming that zlib is the cause.
- `tests/oracles.test.ts` checks three cases worked by hand from each source's stated rules, not copied from this code's output: two Mirage Metrics examples and one DemurrageGuard sample. The DemurrageGuard case assumes the window ends on September 14. That date is our assumption, not something the sample states.
- `.github/workflows/determinism.yml` runs `npm ci`, `npm run check`, and `npm run golden:check` on Node 20, 22, and 24, on every push and pull request.

## Built with Hyper Elements

- Four outputs are Hyper Elements designs: `Page` for the worksheet and the dispute page, `Email` for the carrier note, and `Document` for the PDF. `claim.txt` is the plain-text view of the same claim. The refusal page is also a `Page`, with the same theme.
- A shared theme in `src/render/theme.ts` sets the colors and fonts.
- The day-level provenance line is a typed custom block, `ProvenanceChip`, defined with `defineElement` in `src/render/provenance.tsx`.
- `tests/sdk-contract.test.ts` checks that `validate()` flags a bad prop and that `render()` rejects it. The worksheet, email, and dispute tests fail on any error diagnostic from `render()`.

## How this compares

Free time, weekends, holidays, and invoice variance also appear in other demurrage and detention calculators, so this repo does not claim them as differences. We have not run other calculators on the same records, so we do not claim this one does more. The claims here are the ones the tests check: the refusals and the repeatable output.

## Layout

- `src/model/`: the record type and the start rule
- `src/engine/`: the clock (counting, free time, tiers)
- `src/guardrails/`: the eight refusals
- `src/render/`: the view model that every output reads, the designs, and the refusal page
- `src/pdf/`: the PDF design. `app/dispute/`: the dispute page design
- `src/outputs.ts`: the five outputs, in order
- `scripts/golden.ts`: writes and checks the golden hashes
- `fixtures/`: records, oracles, and golden hashes

## License

MIT. See `LICENSE`.
