# Reference

This page has the details the [README](../README.md) leaves out: the record fields, the charge steps, every refusal check, the full limits, and how the checks work.

## Record fields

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

Every convention is required. The tool does not fill in defaults.

- `startConvention`: `discharge` starts the count at `dischargedAt`. `availability` starts it at `availableAt`.
- `startDay`: `counts` makes the start date day 1. `next` makes the day after the start date day 1.
- `returnDay`: `counts` includes the return date. `excluded` leaves it out.
- `freeBasis` and `chargeBasis`: `calendar` counts every day. `working` skips weekends and the listed holidays.
- `timezone`: an IANA zone name, such as `America/Los_Angeles`. Times are written `YYYY-MM-DDTHH:mm` as local times in that zone. The count uses only their calendar dates. The zone labels the times and does not shift them.
- `currency`: three uppercase letters, such as `USD`. The tool checks the shape, not the list of codes.
- `container`: four letters and seven digits, such as `TESU1234567`. The tool checks the shape, not the check digit.
- `freeDays`: a whole number, zero or more.
- `holidays`: dates as `YYYY-MM-DD`. Required when either basis is `working`. An empty list `[]` is allowed.
- `tiers`: one or more `{ "upTo", "rate" }` entries. `upTo` is the last charged day that the tier prices, and it is inclusive. Caps are whole numbers that rise from tier to tier. Only the last tier may be open (`"upTo": null`). Rates are above zero.
- `carrier`, `invoice`, `gateOutAt`: optional. The invoice gives the variance. The gate-out time is recorded for reference only. It does not change the charge.

## How the charge is computed

1. The first counting day is the start date. With `startDay` set to `next`, it is the day after.
2. Free days are used up in order, on the free-time basis.
3. Charged days are the days after the last free day, up to and including the return. They must count on the charge basis. The return day is left out when `returnDay` is `excluded`.
4. With zero free days, charging starts on the first counting day.
5. Tiers price the charged days in order. Each cap is inclusive.
6. Variance is billed minus computed, in days and in money. If the invoice currency differs from the record's currency, no variance is stated, and the worksheet says why.

On a working basis, weekends are Saturday and Sunday. Holidays are only the dates the record lists.

## Refusals

When a check fails, the CLI prints `REFUSED [id] reason` for each failed check. It writes `refusal.html`, which lists each failed check with its reason. The page shows the container and carrier as the record gives them, and it says that no charge is computed. No claim file is written.

A file that is not JSON is refused as `record-json`, and the page is still written.

![Refusal page for fixture B: one failed check, its reason, and no charge](img/refusal-desktop.png)

| ID | What it refuses |
|---|---|
| `start-timestamp-missing` | no start time for the declared convention |
| `timestamps-malformed-or-out-of-order` | a time not written `YYYY-MM-DDTHH:mm`, or times out of order, such as a return before the start or the gate-out |
| `tier-caps-invalid` | caps that are not whole numbers rising from tier to tier, an open tier that is not last, or a rate that is not above zero |
| `holidays-missing-for-working-basis` | a working basis with no `holidays` field |
| `timezone-missing-or-invalid` | no timezone, or one that is not an IANA zone |
| `day-counts-invalid` | negative or fractional free days, or an invoice with no `billedDays` or negative ones |
| `convention-undeclared` | a missing or unknown convention, a currency that is not 3 uppercase letters, or a record that is not a JSON object |
| `container-number-shape` | a container number that is not 4 letters and 7 digits |

## Limits

- Combined per-diem window: one allowance covers terminal and equipment time. Carriers that bill demurrage and detention separately may compute a different number. We compute one window, and we refuse a record that doesn't declare its own conventions.
- Gate-out is shown for provenance only and does not change the window.
- Weekends are Saturday and Sunday. Holidays are only the dates the record lists; none are looked up.
- Federal billing and dispute rules (46 CFR part 541) are not modeled. This is not legal advice.

The first bullet is the approved limitation text, word for word. The claim files carry the same text.

## How the checks work

- `npm run check` runs the typecheck, the test suite, the demo, and the refusal demo.
- `npm run golden:check` compares the exit code and the output hashes for seven fixture records in `fixtures/golden`. They are the demo record, the refusal record, and five edge variants. After an intended change to an output, run `npm run golden` and commit the new hashes.
- The committed hashes match on Node 20.19, 20.20, 22.23, and 24.22 on Linux x64. If a later Node or PDF library version changes a hash, `golden:check` fails. Regenerate a hash only after confirming the cause.
- `tests/oracles.test.ts` checks two worked cases from the Mirage Metrics calculator page: 7 charged days for $800.00 on a split basis, and 9 charged days for $1,100.00 on calendar days.
- `.github/workflows/determinism.yml` runs `npm ci`, `npm run check`, and `npm run golden:check` on Node 20, 22, and 24, on every push and pull request.
- Each of the eight refusal checks has a test that refuses a bad record and a test that accepts a good one, in `tests/guardrails.test.ts`.

## Hyper Elements in detail

- Four of the five files are Hyper Elements designs: `Page` for the worksheet and the dispute page, `Email` for the carrier note, and `Document` for the PDF. The refusal page is also a `Page`, with the same theme. `claim.txt` is plain text.
- A shared theme in `src/render/theme.ts` sets the colors and fonts. Most colors come from the theme. The provenance chip sets two of its own.
- The day-level provenance line is a custom block, `ProvenanceChip`, defined with `defineElement` in `src/render/provenance.tsx`.
- `tests/sdk-contract.test.ts` checks that `validate()` reports an error for a bad prop without throwing. The worksheet, email, and dispute tests fail on any error diagnostic from `render()`.

## Comparison with other calculators

We have not run other demurrage and detention calculators on the same records, so this page does not claim this tool does more than they do. What the tests check is narrower: the refusals, and the same output for the same record.

## Layout

- `src/model/`: the record type and the start rule
- `src/engine/`: the clock (counting, free time, tiers)
- `src/guardrails/`: the eight refusal checks
- `src/render/`: the view model that every output reads, the designs, and the refusal page
- `src/pdf/`: the PDF design. `app/dispute/`: the dispute page design
- `src/outputs.ts`: the five outputs, in order
- `scripts/golden.ts`: writes and checks the golden hashes
- `fixtures/`: records, oracles, and golden hashes
