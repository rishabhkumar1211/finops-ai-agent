# GST and compliance notes

These notes explain what the script computes and where its limits are. They are general information, not tax advice. For rule questions (due dates, QRMP, MSME 45-day rule, 43B(h), 180-day ITC reversal), use `ask "<question>"`, which returns curated notes with official sources.

## What the script computes

- **Output GST** = taxable value × rate for invoices issued in the month.
- **Input tax credit (ITC)** = GST on vendor bills dated in the month (the `--bills` file). The script assumes every bill is eligible for credit, which is not always true (for example blocked credits, or supplier non-filing).
- **Net payable** = output GST − input credit. A negative result means unused credit, normally carried forward.
- **CGST/SGST split** in `gst-calc` assumes an intra-state supply. Inter-state supplies attract IGST equal to the total GST.

## What the script does not do

- It does not know the correct GST rate for a product or service. Rates depend on the HSN/SAC code and change by notification. Use the rate on the actual invoice and confirm current rates with a CA or the official GST portal.
- It does not handle credit notes, reverse charge, exports, composition scheme, advance receipts or time-of-supply rules.
- It does not file anything.

## Filing calendar used by `deadlines`

| Filing | Day of month | Applies to |
|---|---|---|
| TDS payment | 7th | TDS deducted in the previous month |
| GSTR-1 | 11th | Outward supplies, monthly filers |
| GSTR-3B | 20th | Summary return and payment, monthly filers |

Businesses on the QRMP scheme, composition taxpayers, and those with specific due-date extensions follow different dates. Due dates can change by government notification, and weekends or holidays can shift practical deadlines. Always confirm on the official portal.

## How to phrase answers

State the figure, say it is indicative, and suggest reconciliation with books or the GST portal before filing. Do not tell the user a filing is correct or that they owe a specific legal amount.
