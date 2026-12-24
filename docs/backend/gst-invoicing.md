# GST invoicing

How invoices, bills and receipts work, and where the code lives. Added with
migration `0018_gst_invoicing`. Open follow-ups are in
[pending work](../pending-work.md), item 17.

## What a business gets

| Business | Document issued | GST on it |
| --- | --- | --- |
| Not GST-registered (the default) | **Receipt** | none |
| GST-registered | **Tax Invoice** | CGST + SGST, or IGST for another state |
| Registered, nothing taxable on the bill | **Bill of Supply** | none |
| Composition scheme | **Bill of Supply** | none (never a Tax Invoice) |

The counter can override the choice per bill ("Bill as": Auto, Tax invoice, Bill
of supply, Receipt). Cancelling an issued Tax Invoice also issues a **Credit
Note**. Credit notes cannot be chosen at the counter.

Receipts are free for every plan. GST registration, Tax Invoices, Bills of Supply,
the Invoices page and the exports need the `invoices` feature
(`tenantHasInvoices()` in `lib/orders/invoices.js`). A business whose plan lapses
falls back to receipts with no GST.

## Settings

Settings, Tax (`components/business/settings/tax-section.jsx`) saves
`tenants."taxSettings"` through `/api/business/tax-settings`. Owners and managers
save it; any signed-in team member can read it (the register needs it).

`lib/orders/gst/tax-settings.js` holds the shape and checks: registered or not,
composition, GSTIN (format, state code and check character), legal name, PAN,
state, licences (such as FSSAI), default GST rate, whether prices include GST,
default document, number prefix (up to 4 characters), footer, terms, signatory and optional signature and stamp images
name. Each product has its own optional rate, HSN/SAC and inclusive flag
(`lib/catalog/product-gst.js`); each customer an optional GSTIN and business name.

## Pricing

`computeOrderPricing()` (`lib/orders/order-pricing.js`) takes an optional `gst`
input. `loadGstContext()` (`lib/orders/gst/order-gst.js`) supplies it for a
registered business, so tax is worked out per item:

- Rate: the product's own rate, else the business default. A product rate of 0 is
  a real rate.
- Exclusive prices add tax on top; inclusive prices do not. `orders."taxAmount"`
  holds **only tax added on top**, so `subtotal + delivery + taxAmount - total` is
  still the total discount.
- Discounts come off the lines in proportion before tax. Delivery is taxed at the
  default rate.
- A business that is not registered keeps the old flat register `taxRate`.
- **Online store orders (checkout and bookings) never add GST on top.** The cart
  says "GST & taxes: Included" and the shopper pays the listed price, whatever
  the "prices include GST" setting says (that setting is for the register and
  Orders). The invoice then backs the tax out of the amount paid, using each
  product's rate. Decided 23 Dec 2026; changing it means showing GST in the cart,
  product and booking pages first.

The register shows the server's figures when the quote describes the current
cart (`components/pos/workspace/use-cart-pricing.js`), so payment rows add up to
the server total.

The maths is `lib/orders/gst/gst-calc.js`. It is pure and has no database access.

## Issuing a document

`createInvoiceForOrder()` runs when an order is completed. It is idempotent: one
primary document per order.

1. `buildInvoiceTax()` (`lib/orders/invoice-tax.js`) rebuilds the tax from the
   order. **The invoice always adds up to what the customer paid**: it tries the
   business's pricing mode, then the mode the order was charged in, and carries any
   remainder as round-off.
2. `allocateInvoiceNumber()` (`lib/orders/invoice-numbering.js`) takes the next
   number in the series (type, financial year April to March) with one atomic
   upsert on `invoice_sequences`, inside the same transaction as the insert, so a
   failed insert does not burn a number. Format: `INV/26-27/0001` (16 characters
   at most). Prefixes are `INV`, `BOS`, `RCP`, `CN`, or the business's own, which adds B, R or C for bill of supply, receipt and credit note (HR, HRB, HRR, HRC) so the separate series never repeat a number.
3. The seller, buyer, place of supply and rate-wise breakup are **snapshotted**
   on the invoice. Later edits to settings never change an issued document.

Cancelling a Tax Invoice (`cancelInvoiceForOrder()`) marks it cancelled and
inserts a linked Credit Note in the same transaction. Re-completing the order
issues a fresh Tax Invoice; a cancelled receipt or Bill of Supply is revived.
**Numbers are never reused.**

`lib/orders/invoice-actions.js` has the two actions on the Invoices page:
cancel with a reason, and convert a receipt or Bill of Supply to a Tax Invoice
(voids the old one, issues a new one in the Tax Invoice series).

Invoices issued before this change keep their numbers and amounts. They are
receipts that print their old single "GST (x%)" line and heading
(`isLegacyTaxedInvoice()` in `lib/orders/gst/doc-type.js`).

## Where it shows

- **Invoices page** (`app/business/invoices/page.js`): type, status and date
  filters; totals for documents, billed, taxable value and GST; share, print,
  open, cancel, issue tax invoice; two CSV downloads.
- **CSV exports** (`/api/business/invoices/export`): the sales register, and a
  rate and HSN-wise summary. Credit notes count as negative, cancelled documents
  carry no amounts, and text is defused against spreadsheet formulas
  (`lib/orders/invoice-export.js`).
- **Customer page** (`app/t/[slug]/invoice/[id]/page.js`) and the shared parts in
  `components/invoice/gst-sections.jsx`.
- **80 mm and 58 mm thermal print** (`lib/printing/escpos.js`), with the GST
  content in `lib/printing/invoice-gst-layout.js`. The bill printed from the
  register before the sale is complete is headed with the counter's choice, or
  just "Bill".

## Deploying

1. Run `npm run migrate` **before** the new code goes live (0018 and 0019).
   Completing an order writes to `invoice_sequences` and the new invoice columns,
   and the Invoices list and invoice pages read `invoices."dueDate"` (0019).
2. Run `node --env-file=.env scripts/data/backfill-gst-invoices.mjs` to see what
   needs fixing, then again with `--apply`. It fills financial years and repairs
   numbering counters, and lists documents that need a human look. It never
   rewrites an issued document or turns an old invoice into a Tax Invoice.
3. Check the pre-release items in the
   [release checklist](../testing/release-test-checklist.md).

Rolling back the migration deletes credit notes. Prefer a forward fix.

## Bill printed before the sale is completed

The register's thermal bill and its browser fallback show the title the counter
chose ("Bill" until then), the seller GSTIN, PAN and licences, and the buyer
GSTIN. There is no invoice yet, so the seller block is read from
`/api/business/tax-settings` (`lib/pos/seller-tax.js`, kept for a minute, given
1.5 seconds); if that fails the bill prints without it. No tax is shown on it.

## Export permission

The CSV exports need their own grant, `invoices:export` (shown as an Export
button on the Invoices row of the team permission matrix). Owners and managers
always have it. Staff who were given Invoices before this change keep viewing,
adding, editing and deleting but must be given Export to download the register;
a legacy plain `invoices` grant still means everything, export included.

## Free plan

Receipts are issued on every plan. Without the `invoices` feature the Invoices
menu is hidden and the page shows an upgrade card (`GET /api/business/invoices`
answers `hasInvoices: false` with no rows). The register can still print a
receipt: `GET /api/business/invoices/:id` and the PDF stay open for receipts.
Team members can only be given the Invoices permission when the feature is on
(`lib/auth/permission-features.js`).

## Payment tracking

An invoice's payment state is worked out, not stored (`lib/orders/invoice-payment.js`,
database side in `invoice-receivables.js`): **Paid**, **Part paid**, **Unpaid**
or **On account** (put on the customer's account with the Outstanding payment
method). A customer's dues are one figure (`customers."outstandingAmount"`), so
it is laid over their on-account invoices newest first: their payments clear the
oldest bills first. The only new stored field is `invoices."dueDate"`
(`YYYY-MM-DD`, null = never overdue).

- **Terms** (`taxSettings.paymentTermsDays`, Settings, Tax & invoices) set the due
  date when an invoice is issued; "Set due date" changes one invoice.
- The Invoices page shows a Payment column, "To collect" and "Overdue" totals,
  a payment filter (`?payment=open|overdue`), **Send reminder** (WhatsApp, with
  the amount, due date and invoice link) and **Record payment**. Record payment
  uses the existing customer collection route and is offered for on-account
  invoices; a bill that is simply unpaid is collected where it is edited.
- The A4 PDF and the invoice page show the balance due and the due date.

## Look and payment details

`taxSettings` also holds logo, accent colour, bank details, "print a UPI QR" and
the default print format. They are read from the **current** settings every time
an invoice is shown (`lib/orders/invoice-design.js`), not from the snapshot, so a
new bank account reaches bills still waiting to be paid. The UPI ID is the one in
Settings, Payments. The QR (`lib/printing/upi-qr.js`) carries the amount still
due, so it is only printed while something is due.

**Default print** (`auto`, `thermal`, `a4`, `page`, `lib/printing/print-invoice.js`)
decides what the Print and Invoice buttons do; "auto" keeps the earlier behaviour
(thermal printer if one is connected, else the print page).

## Monthly GST and the accountant's pack

`GET /api/business/invoices/gst-summary?month=YYYY-MM` feeds the Monthly GST
panel: tax by rate, B2B and consumer sales, credit notes, and warnings (no GSTIN,
lines without an HSN/SAC). On the export route (`invoices:export`):

- `?report=gstr1&month=` the JSON the GST offline tool imports for GSTR-1
  (`lib/orders/gst/gstr1.js`): `b2b`, `b2cl` (inter-state to unregistered, over
  Rs 2.5 lakh), `b2cs`, `cdnr`, `cdnur`, `hsn`, `doc_issue`. Credit notes against
  consumers take off `b2cs`. Aggregate turnover (`gt`, `cur_gt`) is left at 0.
  Bills of supply and receipts are not in it.
- `?report=accountant&month=` a ZIP (`lib/orders/accountant-pack.js`) with
  README, sales register, rate summary, the GSTR-1 file and every document as a
  PDF (PDFs are left out above 500 documents a month).

The field names follow the offline tool's JSON from memory of its schema: import
one file into the tool and let the accountant check it before the first filing.

## Signature and stamp

Uploaded in Settings > Tax (type `signature` / `stamp`, folder `settings`, 2 MB,
PNG/JPG/WebP) and saved as `taxSettings.signatureUrl` / `stampUrl`. The save
route rejects any address that is not one of the business's own store images.
They are copied onto each invoice's `seller` snapshot, so an invoice keeps the
signature it was issued with. They show on the invoice page and the A4 PDF
(`lib/printing/pdf-image.js` fetches them as a small white-background JPEG from
Cloudinary, 4 second limit; if that fails the PDF is made without them). The
thermal print has no images. Invoices issued before this keep no images.

## Known limits

- Online store prices are final, so a business that prices exclusive at the
  register sees a different tax split on store orders (backed out of the price)
  than on counter orders (added on top). Both invoices add up to what was paid.
- No e-invoicing (IRN), e-way bill or GSTR filing; the CSV is for your accountant.
- The A4 PDF (`lib/printing/invoice-pdf.js`, written with the small
  `pdf-writer.js`) embeds a Noto Sans subset (`lib/printing/fonts/`, SIL OFL),
  so the rupee sign and accented Latin print. Devanagari (Hindi, Marathi,
  Nepali) prints too: `invoice-pdf-response.js` loads `pdf-indic.js` (fontkit
  shaping + Noto Sans Devanagari) only when the document has Devanagari text,
  so other invoices never pay for it, and a Devanagari PDF is about 200 KB. The
  font is the whole file, not a subset, because conjunct glyphs are reached
  through its substitution tables; to change it rerun
  `scripts/data/build-pdf-indic-font.mjs`. Other scripts (Tamil, Bengali, Arabic
  ...) still print as "?"; the page and the thermal print show them. There is
  no 80 mm PDF. To change the Latin character set, rerun
  `scripts/data/build-pdf-font.mjs` (see its header).
- Rates in the Tax settings hints (`lib/business/gst-presets.js`) are common
  starting points. Confirm them with an accountant.
