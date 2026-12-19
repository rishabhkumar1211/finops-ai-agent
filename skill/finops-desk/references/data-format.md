# Data format

The helper reads `.csv` (UTF-8) and `.xlsx` files as exported from accounting tools. It finds the header row by itself (title rows such as the company name, report name and period above it are skipped) and matches columns by name, ignoring case, spaces and punctuation. Columns it does not recognise are listed by `check` and ignored. Old `.xls` files must be re-saved as `.xlsx` or `.csv`.

## Sales invoices / receivables

Needed: a **customer** column, an **invoice date** column and an **amount** (taxable value, total, or a balance column on an outstanding report). Everything else is optional but improves the answers.

| Meaning | Recognised column names (examples) |
|---|---|
| Invoice number | Invoice No, Invoice Number, Voucher No, Ref. No., Bill No, Document No |
| Customer | Customer Name, Party Name, Party's Name, Client, Buyer, Billed To, Particulars (Tally) |
| Invoice date | Invoice Date, Date, Voucher Date |
| Due date | Due Date, Due On, Payment Due |
| Payment terms (used when there is no due date) | Payment Terms, Credit Days, Terms ("30", "Net 30") |
| Taxable value | Taxable Value, Taxable Amount, Amount, Net Amount, Subtotal |
| GST rate | GST %, GST Rate, Tax Rate |
| GST amount | GST Amount, Tax Amount, or split CGST / SGST / UTGST / IGST / Cess columns (Central Tax Amount, State Tax Amount, Integrated Tax Amount), which are added up |
| Invoice total | Total, Invoice Total, Gross Total, Invoice Value, Opening Amount (Tally bills receivable) |
| Amount still owed | Balance, Balance Due, Pending Amount, Outstanding, Amount Due |
| Paid date | Paid Date, Payment Date, Received On |
| Status | Status, Invoice Status, Payment Status |
| GSTIN | GSTIN, GSTIN/UIN, GST No, Customer GSTIN |
| Email / contact | Email, Client Email, Party Email / Contact, Contact Person |

How rows are read:

- **Paid or not.** An invoice is paid if it has a paid date, a status starting with Paid, Received, Settled, Closed or Cleared, or a balance of 0. With a balance column, partly paid invoices count only the balance as owed.
- **No payment columns.** If the file has no paid date, balance or status column (a plain Tally Sales Register, for example), every invoice is treated as unpaid and `check` warns about it. Use an outstanding or bills receivable report for receivables.
- **Void, cancelled and draft** invoices are skipped and listed by `check`.
- **No due date and no terms:** 30 days after the invoice date is assumed, with a warning.
- **GST:** worked out from whichever of taxable value, rate, GST amount and total are present. With none, GST is 0 and `check` warns.
- **Footer rows** such as Grand Total and Opening/Closing Balance are ignored. Rows with a missing customer, an unreadable date or a negative amount (credit notes) are skipped with the reason.

Amounts may include ₹, Rs, Indian or international digit grouping, brackets for negatives, and Tally's Dr / Cr suffix. Dates may be `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YY`, `1-Oct-2026`, `1-Oct-26` or Excel date cells.

## Purchase bills (for GST input credit)

Needed: a **supplier** column (Supplier, Vendor, Party Name, Particulars), a **bill date** column (Bill Date, Date, Invoice Date) and an amount. GST is read the same way as for sales invoices.

## Example

```
Invoice No,Customer,Invoice Date,Due Date,Taxable Value,GST %,Balance,Email,Contact Person
INV-2401,Acme Traders,18/10/2026,17/11/2026,125000,18,47500,accounts@acme.example,Ritu Sharma
INV-2402,Acme Traders,07/12/2026,06/01/2027,64000,18,75520,accounts@acme.example,Ritu Sharma
```

## Best exports from common tools

- **Tally Prime / ERP 9:** Display More Reports > Statements of Accounts > Outstandings > Receivables (Bills Receivable), exported to Excel. For GST, the Sales Register and Purchase Register (with tax columns).
- **Zoho Books:** Sales > Invoices > Export (includes Status, Total and Balance). Purchases > Bills > Export for bills.
- **Vyapar / Busy / Excel:** any sale or purchase register with the columns above.
