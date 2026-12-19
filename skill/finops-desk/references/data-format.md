# Data format

All files are UTF-8 CSV with a header row. Column names are case-insensitive. Dates are `YYYY-MM-DD`. Amounts are plain numbers (no currency symbol, no thousands separators). Wrap text containing commas in double quotes.

## invoices.csv (sales invoices)

| Column | Required | Meaning |
|---|---|---|
| `id` | yes | Invoice number, e.g. INV-2401 |
| `client` | yes | Customer name (used for grouping, spell consistently) |
| `description` | no | What was sold |
| `amount` | yes | Taxable value **before** GST |
| `gst_rate` | yes | GST percentage, e.g. 18 |
| `issue_date` | yes | Invoice date |
| `due_date` | yes | Payment due date |
| `paid_date` | no | Leave empty while unpaid |
| `client_email` | no | Used as the "to" in reminder drafts |
| `client_contact` | no | Name used in the greeting |

Status is derived: `paid_date` present = paid; otherwise past `due_date` = overdue; otherwise pending.

## bills.csv (vendor bills, for input tax credit)

| Column | Required | Meaning |
|---|---|---|
| `id` | yes | Bill number |
| `vendor` | yes | Supplier name |
| `amount` | yes | Taxable value before GST |
| `gst_rate` | yes | GST percentage |
| `bill_date` | yes | Bill date |

## Example

```
id,client,description,amount,gst_rate,issue_date,due_date,paid_date,client_email,client_contact
INV-2401,Acme Traders,"Bulk stationery",125000,18,2026-10-18,2026-11-17,2026-12-13,accounts@acme.example,"Ritu Sharma"
INV-2402,Acme Traders,"Packaging material",64000,18,2026-12-07,2027-01-06,,accounts@acme.example,"Ritu Sharma"
```

## Exporting from common tools

Most accounting tools (Tally, Zoho Books, Vyapar, Busy) can export an invoice register to CSV or Excel. Rename or add columns to match the layout above, or ask the agent to reshape the export into this format and show you the result before using it.
