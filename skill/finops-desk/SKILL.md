---
name: finops-desk
description: "Runs a read-only finance desk for small Indian businesses straight from their accounting exports (Tally, Zoho Books, Vyapar, Busy or Excel; CSV or .xlsx) - money owed, overdue invoices and who to chase first, receivables aging, client payment risk, monthly GST position, TDS/GSTR deadlines and payment reminder drafts. Use when the user asks about overdue invoices, cash owed, collections, GST payable, compliance dates, a client's credit risk, or wants a payment reminder written."
---

# FinOps Desk

A finance-operations workflow for small Indian businesses. It reads the user's own invoice and bill exports, answers questions about receivables, GST and compliance, and drafts payment reminders. It is **read-only**: it never sends email, never changes the user's files and makes no network calls.

## Requirements

- Node.js 18 or newer on the user's machine. Nothing else to install, and no API keys.
- A sales invoices or receivables export (required) and optionally a purchase bills export (for GST input credit), as `.csv` or `.xlsx`. The user does **not** need to reformat it: column names from Tally, Zoho Books, Vyapar, Busy and most Excel registers are recognised, title rows above the header are skipped, and dates like `18/10/2026`, `1-Oct-26` or Excel dates all work. Old `.xls` files must be re-saved as `.xlsx` or `.csv`.

## How to run the helper

The script is `scripts/finops.mjs` inside this skill's folder (it uses the files in `scripts/lib/` next to it). Run it with Node from the folder that holds the user's files, passing the script's full path:

```
node <skill-folder>/scripts/finops.mjs <command> --invoices <file> [--bills <file>] [options]
```

Output is JSON. Errors are JSON on stderr with a non-zero exit code.

| Command | Use it to |
|---|---|
| `check` | See what was read: which columns matched, rows used, rows skipped and why, date range, warnings. **Run this first on any new file.** |
| `summary` | Outstanding, overdue, collected this month, aging, who to chase first, this month's GST, next deadlines |
| `list [--status overdue\|pending\|paid] [--client NAME] [--limit N]` | Invoices, most overdue first, with the balance still owed |
| `aging` | Unpaid balances bucketed by how late they are |
| `client <name>` | Totals, overdue invoices, average delay, risk level (and GSTIN if the export has one) for one client |
| `gst [--month YYYY-MM]` | Output GST on sales minus input credit from bills = net payable |
| `deadlines [--count N]` | Upcoming TDS, GSTR-1, GSTR-3B dates (monthly filers) |
| `remind <invoiceId> [--tone polite\|firm]` | Draft a reminder email for the balance still owed (never sent) |
| `gst-calc <amount> <rate> [--inclusive]` | GST with CGST/SGST/IGST split |
| `demo invoices` / `demo bills` | Print sample data so the user can try the skill without their own files |

Options: `--invoices <file>` (default `invoices.csv` or `invoices.xlsx` in the current folder), `--bills <file>` (optional), `--company <name>` to sign reminder drafts, `--today YYYY-MM-DD` to report as of another date.

## Workflow

1. **Find the data.** Ask the user which export to use, or look in the working folder for an obvious one (an invoice register, outstanding or bills receivable report). If they have none, offer demo data (`demo invoices > invoices.csv`, `demo bills > bills.csv`) and say clearly that the figures are sample data.
2. **Check it before answering.** Run `check --invoices <file>` (and `--bills <file>` if given). Tell the user in one or two lines what was read: how many invoices, the date range, and every warning and skipped-row reason. Ask them to confirm if anything looks wrong, such as a client column picked from the wrong header.
   - If `check` warns that the file has **no payment information**, every invoice is being treated as unpaid and the overdue figures will be too high. Say so plainly, and suggest an export that has balances: Tally's **Outstandings > Receivables (Bills Receivable)** report exported to Excel, or Zoho Books **Invoices** export with the Balance column.
   - If `check` fails with "Could not find column(s)", show the user the columns it found and ask which ones hold the customer name, invoice date and amount. Then make a copy of the file with those headers renamed, show them the change, and run `check` on the copy. Never edit the user's original file.
3. **Pick the command that answers the question.** For an open question ("how are we doing?") start with `summary`. Run extra commands only when needed. Never guess numbers: every figure in your answer must come from script output.
4. **Answer first, then detail.** Lead with the direct answer, for example "₹3.87 L is overdue across 3 invoices; chase INV-2405 first". Use Indian digit grouping (₹2,47,800) and name invoice IDs. If the output has `dataWarnings`, mention the ones that affect the answer.
5. **For chasing payments**, run `client <name>` for context and then `remind <id>` (add `--company "<business name>"` if you know it). Show the draft in full and say it is a draft. Read `references/reminder-playbook.md` for tone choices.
6. **For GST and compliance**, add one sentence that the figures are indicative and should be checked with the user's CA or the GST portal. Read `references/gst-and-compliance.md` if the question goes beyond what the script computes.

## Rules

- Read-only. Do not send emails, edit the user's files or claim to have done so. If asked to send a reminder, give the draft and let the user send it.
- Do not invent invoices, clients, rates or dates. If the script reports an error, show it and follow step 2.
- Do not give tax or legal advice. Explain what the numbers show and recommend professional confirmation for filings, rate questions and disputes.
- Keep client data local. Do not paste invoice data into third-party services without the user's say-so.

## Optional: Agensi tools

If the user's agent is connected to Agensi and has tools available, three fit this workflow. All are optional and the skill works fully without them:

- **File-to-text parsing** (documents in): when the user only has PDF or scanned invoices, extract the invoice number, customer, date, due date, taxable value, GST and amount still owed, and write them to a new CSV with headers such as `Invoice No, Customer, Invoice Date, Due Date, Taxable Value, GST %, Balance`. Show the user the extracted rows and get confirmation, then run `check` on that CSV.
- **Company data / business lookup** (company data in): when the user asks whether to extend credit to a client, run `client <name>` first, then, if the user agrees, look up the company's public profile (by GSTIN if `client` returned one, otherwise by name) for registered status, size and website. Present it next to the payment history. It is not a credit score, and the payment history in the user's own data comes first.
- **Email verification** (before a reminder goes out): check that the reminder's `to` address is deliverable, so the user's reminder does not bounce. The skill still only drafts the reminder; the user sends it.

Tool runs on Agensi are priced per call and approved by the user. Tell the user which tool you want to run and why, and never run a paid tool without their go-ahead. Send only what a tool needs (one file, a company name or GSTIN, an email address), never the whole invoice list.

## Example prompts

- "Here's my Tally outstanding report. What should I chase first this week?"
- "How are we doing this month?"
- "Draft a firm reminder for INV-2405."
- "Is Delta Logistics a credit risk?"
- "What is our net GST payable for December?" (with the purchase register as `--bills`)
- "Which filings are due in the next two weeks?"
