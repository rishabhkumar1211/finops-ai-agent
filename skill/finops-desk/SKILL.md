---
name: finops-desk
description: "Runs a finance desk for small Indian businesses straight from their accounting exports (Tally, Zoho Books, Vyapar, Busy or Excel; CSV or .xlsx) - money owed, overdue invoices, receivables aging, client payment risk, monthly GST position and TDS/GSTR deadlines (monthly or quarterly QRMP), plus collections: one escalating reminder per late client, sent through the user's own email after their approval, with a log so nobody is chased twice. Answers GST and MSME payment-rule questions from sourced notes. Use when the user asks about overdue invoices, cash owed, chasing late payers, GST payable, filing dates, a client's credit risk, MSME 45-day rule or interest, or wants payment reminders written or sent."
---

# FinOps Desk

A finance-operations workflow for small Indian businesses. It reads the user's own invoice and bill exports, answers questions about receivables, GST and compliance, and runs collections: it drafts one reminder per late client, you send them through the user's own email after they approve, and a log stops anyone being chased twice.

The helper script makes **no network calls and never sends email itself**. It never changes the user's exports. The only file it writes is the reminder log (`chase-log.csv`), and only when you run `record-sent`.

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
| `deadlines [--count N] [--filer monthly\|quarterly] [--state NAME]` | Upcoming TDS, GSTR-1, GSTR-3B dates; for quarterly (QRMP) filers also PMT-06 and IFF, with the 22nd/24th GSTR-3B date for their state |
| `remind <invoiceId> [--tone polite\|firm]` | Draft a reminder email for one invoice (never sent) |
| `chase [--udyam UDYAM-XX-00-0000000] [--pay "UPI / bank details"] [--min-amount N] [--cooldown 7]` | Collections run: one email per overdue client listing all their overdue invoices, tone escalating friendly → firm → final notice by lateness and by unanswered earlier reminders. Skips clients reminded within the cooldown (from `chase-log.csv`). Drafts only. |
| `record-sent <client>... \| --all` | After the user's emails have actually gone out: append them to `chase-log.csv` |
| `ask "<question>"` | Curated notes, with official sources, on GST and MSME payment rules: monthly and QRMP due dates, 22nd vs 24th states, due-date extensions, MSME 45-day rule and interest, Section 43B(h), 180-day ITC reversal |
| `gst-calc <amount> <rate> [--inclusive]` | GST with CGST/SGST/IGST split |
| `demo invoices` / `demo bills` | Print sample data so the user can try the skill without their own files |

Options: `--invoices <file>` (default `invoices.csv` or `invoices.xlsx` in the current folder), `--bills <file>` (optional), `--company <name>` to sign reminders, `--filer` and `--state` so `summary` shows the right deadlines, `--contacts <file>` for a customer list with emails, `--log <file>` for the reminder log (default `chase-log.csv`), `--today YYYY-MM-DD` to report as of another date.

## Workflow

1. **Find the data.** Ask the user which export to use, or look in the working folder for an obvious one (an invoice register, outstanding or bills receivable report). If they have none, offer demo data (`demo invoices > invoices.csv`, `demo bills > bills.csv`) and say clearly that the figures are sample data.
2. **Check it before answering.** Run `check --invoices <file>` (and `--bills <file>` if given). Tell the user in one or two lines what was read: how many invoices, the date range, and every warning and skipped-row reason. Ask them to confirm if anything looks wrong, such as a client column picked from the wrong header.
   - If `check` warns that the file has **no payment information**, every invoice is being treated as unpaid and the overdue figures will be too high. Say so plainly, and suggest an export that has balances: Tally's **Outstandings > Receivables (Bills Receivable)** report exported to Excel, or Zoho Books **Invoices** export with the Balance column.
   - If `check` fails with "Could not find column(s)", show the user the columns it found and ask which ones hold the customer name, invoice date and amount. Then make a copy of the file with those headers renamed, show them the change, and run `check` on the copy. Never edit the user's original file.
3. **Pick the command that answers the question.** For an open question ("how are we doing?") start with `summary`. Run extra commands only when needed. Never guess numbers: every figure in your answer must come from script output.
4. **Answer first, then detail.** Lead with the direct answer, for example "₹3.87 L is overdue across 3 invoices; chase INV-2405 first". Use Indian digit grouping (₹2,47,800) and name invoice IDs. If the output has `dataWarnings`, mention the ones that affect the answer.
5. **For one invoice**, run `client <name>` for context and then `remind <id>` (add `--company "<business name>"`). Show the draft in full and say it is a draft. Read `references/reminder-playbook.md` for tone choices.
6. **For chasing everyone (collections run)**, follow "Collections run" below.
7. **For GST or MSME rule questions**, run `ask "<question>"` first and answer only from the notes it returns, naming their sources and the date they were checked. If no note answers the question directly, say you have no verified note on it and suggest a CA or the GST portal; do not answer rule questions from memory. For deadlines, ask once whether the user files monthly or quarterly (QRMP) and in which state, then pass `--filer` and `--state`.
8. **For GST figures**, add one sentence that they are indicative and should be checked with the user's CA or the GST portal. Read `references/gst-and-compliance.md` for the limits of the calculation.

## Collections run

1. Ask once for anything missing that improves the emails: business name (`--company`), payment details such as UPI ID or bank account (`--pay`), and, if the user says they are registered on Udyam as micro or small, their Udyam number (`--udyam`). With a Udyam number, firm and final reminders mention the MSMED Act 45-day limit and interest; never add that line for a business that has not said it is registered.
2. Ask whether recent payments are in the export. Reminders sent to a client who has already paid do real damage, so if the export is more than a few days old, suggest a fresh one first.
3. If `check` or `chase` shows clients without email addresses (Tally outstanding reports usually have none), ask for a customer list with emails (Tally: List of Ledgers / Sundry Debtors export; Zoho Books: Customers export) and pass it as `--contacts <file>`.
4. Run `chase` with those options. Show the user a short table: client, tone, amount, invoices, email address. Show each full draft on request, and flag clients with no email address (`needsEmail`) and anyone in `skipped` with the reason.
5. **Ask for approval before sending anything**, for example: "Send these 4 reminders (₹4.46 L in total) now?" The user may drop clients or edit drafts. Treat only a clear yes to that list as approval; never send on a schedule or from an earlier yes.
6. Send the approved emails one by one through the email tool the user has connected to you (Gmail, Outlook or similar), exactly as approved, one email per client. If no email tool is connected, give the user each draft to send themselves.
7. After the emails have gone out, run `record-sent` with the names of the clients actually emailed, so the next run skips them for 7 days and escalates the tone if they still have not paid. Tell the user what was sent and when the next reminder is due.
8. If the user wants this weekly, suggest a recurring task in their agent (for example Monday morning) that runs steps 2 to 7, still asking for approval before step 6.

## Rules

- Send nothing without the user's explicit approval of the exact emails, and send only through the user's own connected email tool. Never claim an email was sent unless the email tool confirmed it. Never edit the user's exports.
- Do not invent invoices, clients, rates or dates. If the script reports an error, show it and follow step 2.
- Do not give tax or legal advice. Explain what the numbers show and recommend professional confirmation for filings, rate questions and disputes.
- Keep client data local. Do not paste invoice data into third-party services without the user's say-so.

## Optional: Agensi tools

If the user's agent is connected to Agensi and has tools available, three fit this workflow. All are optional and the skill works fully without them:

- **File-to-text parsing** (documents in): when the user only has PDF or scanned invoices, extract the invoice number, customer, date, due date, taxable value, GST and amount still owed, and write them to a new CSV with headers such as `Invoice No, Customer, Invoice Date, Due Date, Taxable Value, GST %, Balance`. Show the user the extracted rows and get confirmation, then run `check` on that CSV.
- **Company data / business lookup** (company data in): when the user asks whether to extend credit to a client, run `client <name>` first, then, if the user agrees, look up the company's public profile (by GSTIN if `client` returned one, otherwise by name) for registered status, size and website. Present it next to the payment history. It is not a credit score, and the payment history in the user's own data comes first.
- **Email verification** (before a collections run is sent): check that each reminder's `to` address is deliverable, so reminders do not bounce. Show the user any address that fails before asking for approval.

Tool runs on Agensi are priced per call and approved by the user. Tell the user which tool you want to run and why, and never run a paid tool without their go-ahead. Send only what a tool needs (one file, a company name or GSTIN, an email address), never the whole invoice list.

## Example prompts

- "Here's my Tally outstanding report. What should I chase first this week?"
- "How are we doing this month?"
- "Chase everyone who's late." / "Run my collections for this week."
- "Draft a firm reminder for INV-2405."
- "A client is paying after 60 days. Can I charge interest?"
- "Is Delta Logistics a credit risk?"
- "What is our net GST payable for December?" (with the purchase register as `--bills`)
- "Which filings are due in the next two weeks? We file quarterly in Maharashtra."
