# Detention Clock

Detention Clock works out the extra-day charge for one container from the dates and terms you give it, and it shows its work. You give it one container record. It counts the charged days, prices each one, and compares the total with the carrier's invoice. It writes five files from that one calculation. If the record leaves out a rule or contradicts itself, it refuses and writes no claim.

![Demo: one run, the variance, a tier cap change, and a refusal](docs/img/claim-demo.gif)

See the real sample outputs, including the refusal page: https://etvjay.github.io/detention-clock/

## The problem

A container that stays past its free days costs extra every day. Carriers call these daily charges demurrage, detention, or per diem. The arithmetic is fussy. Weekends may not count. Holidays may not count. The start day and the return day may or may not count. One wrong choice can move the bill by hundreds of dollars, and an invoice rarely shows which choices were made.

Detention Clock makes each choice a field you must fill in. It guesses nothing.

## What you give it

One JSON record with:

- the container number, and the carrier if you have it
- the timezone the times are written in
- the start: availability or discharge, and the time of that event
- the return time
- the gate-out time, if you have it. It is shown for reference and does not change the count.
- the free days, and whether they count calendar days or working days
- whether charged days count calendar days or working days
- whether the start day and the return day count
- the holidays, listed by you. The tool does not look them up.
- the price tiers, such as the first 5 charged days at $90, then $180 for the rest
- the carrier's invoice, if you have it: billed days and billed amount

## What it writes

All five files read the same calculation, so their numbers match.

- `claim.txt`: the claim as plain text, with its limits
- `worksheet.html`: the claim checked line by line, with one row for each charged day
- `carrier-email.html`: a note to the carrier's billing team with the computed charge, the invoice, and the difference. It asks the carrier to confirm the conventions or name the one it applied.
- `dispute.html`: a dispute notice. When there is an invoice, the variance is the headline.
- `claim.pdf`: the claim as a PDF. Every charged day is printed. A long claim runs over more than one page.

## A worked example

The carrier, container, and dates are invented. This is not a real bill.

- The container is available on Wednesday, December 2, at 08:00 Pacific time.
- It is returned on Thursday, December 17, at 16:00.
- The first 4 working days are free: December 2, 3, 4, and 7.
- December 9 is a holiday. Weekends do not count.
- The first 5 charged days cost $90 each. Later charged days cost $180 each.

Count the working days from December 2 to December 17, skipping the holiday: 11. Take away the 4 free days, and 7 charged days are left: December 8, 10, 11, 14, 15, 16, and 17.

The first five cost $450. The last two cost $360. The computed charge is $810.00.

The carrier billed 9 days for $1,260.00. That is 2 more days and $450.00 more than the computed charge.

![Worksheet for the example](docs/img/worksheet-desktop.png)

## When it refuses

Sample record B (`fixtures/records/B.json`) is the same record without an availability time. The tool refuses it:

```
REFUSED [start-timestamp-missing] availableAt is required when startConvention is availability
```

It writes `refusal.html`, which lists each failed check and its reason, and says no charge was computed. No claim file is written. The command exits with code 1.

Other checks catch a return before the start, tier caps that do not rise, a working basis with no holiday list, and a container number that is not four letters and seven digits.

## What it does not do

- It counts one window, from the start to the return. The start is availability, or discharge if the record says so.
- Combined per-diem window: one allowance covers terminal and equipment time. Carriers that bill demurrage and detention separately may compute a different number. We compute one window, and we refuse a record that doesn't declare its own conventions.
- Gate-out does not change the count.
- Weekends are Saturday and Sunday. Other work weeks are not modeled.
- It uses only the holidays you list.
- It does not convert currencies. If the invoice is in another currency, it states no variance, in days or in money.
- It does not send anything or file a dispute. You send the files.
- It is not legal advice. It does not model the federal demurrage and detention billing rules (46 CFR part 541).

## How Hyper Elements is used

Four of the five files are Hyper Elements designs. `worksheet.html` and `dispute.html` are Pages, `carrier-email.html` is an Email, and `claim.pdf` is a Document. The refusal page is a Page too. `claim.txt` is plain text, written from the same calculation.

- One theme in `src/render/theme.ts` sets the colors and fonts. The one exception is the line under each charged day, which sets two colors of its own.
- That line is a custom block, `ProvenanceChip`, defined with `defineElement`. It states the day's place in the count and which tier priced it.
- Tests fail if Hyper Elements reports an error for the worksheet, the email, the dispute page, the refusal page, or the chip.

## How to run it

Tested on Node 20.19, 20.20, 22.23, and 24.22 on Linux x64. CI runs the checks on Node 20, 22, and 24.

```sh
npm ci
npm run demo         # writes the five files for the example to dist/
npm run refuse-demo  # refuses a bad record and checks that refusal.html is written and claim.txt is not
npm run check        # typecheck, 124 tests, demo, and refusal demo
npm run site         # builds the sample-output site in site/
```

To run your own record:

```sh
npx tsx src/cli.ts path/to/record.json --out out
```

Exit codes: 0 means all five files were written. 1 means the record was refused, and only `refusal.html` was written. 2 means the command was used wrong.

## What the checks prove

- The same record gives the same bytes when the tests run in UTC and in Pacific/Kiritimati time.
- `npm run golden:check` compares output hashes for seven fixture records with the committed hashes.
- Each of the eight refusal checks has a test that refuses a bad record and a test that accepts a good one.
- No file in `src/`, `scripts/`, or `app/` opens a network connection. The HTML outputs have no images, scripts, or stylesheets to fetch.
- Two worked examples from the Mirage Metrics calculator page match the code: 7 charged days for $800.00, and 9 charged days for $1,100.00 on calendar days.

The details are in [docs/reference.md](docs/reference.md).

## License

MIT. See [LICENSE](LICENSE).
