---
name: finops-desk
description: "Runs a read-only finance desk for small Indian businesses from their own invoice and bill CSV files - receivables aging, who to chase first, client payment risk, monthly GST position, TDS/GSTR filing deadlines, GST calculations and payment reminder drafts. Use when the user asks about overdue invoices, cash owed, GST payable, compliance dates, a client's credit risk, or wants a payment reminder written."
---

# FinOps Desk

A finance-operations workflow for small Indian businesses. It answers questions about receivables, GST and compliance from the user's own CSV files and drafts payment reminders. It is **read-only**: it never sends email and never changes the user's files.

## Requirements

- Node.js 18 or newer on the user's machine (the helper script has no other dependencies).
- An `invoices.csv` (required) and optionally a `bills.csv` (for GST input credit). Column layout: see `references/data-format.md`.
- No API keys are needed.

## How to run the helper

`scripts/finops.mjs` is self-contained. Run it with Node from the folder that contains the user's CSV files:

```
node finops.mjs <command> [options]
```

If the script is not already on disk, write it unchanged to a temporary file and run that file with `node`. Output is JSON.

| Command | Use it to |
|---|---|
| `summary` | Morning overview: outstanding, overdue, collected this month, aging, who to chase, GST this month, next deadlines |
| `list [--status overdue\|pending\|paid] [--client NAME]` | List invoices, most overdue first |
| `aging` | Unpaid money bucketed by how late it is |
| `client <name>` | Totals, overdue invoices, average delay, risk level for one client |
| `gst [--month YYYY-MM]` | Output GST on sales minus input credit from bills = net payable |
| `deadlines [--count N]` | Upcoming TDS, GSTR-1, GSTR-3B dates |
| `remind <invoiceId> [--tone polite\|firm]` | Draft a reminder email (never sent) |
| `gst-calc <amount> <rate> [--inclusive]` | GST with CGST/SGST split |
| `demo invoices` / `demo bills` | Print sample CSVs so the user can try the skill without their own data |

Global options: `--invoices <file>`, `--bills <file>`, `--today YYYY-MM-DD` (for reproducible demos and back-dated reports).

## Workflow

1. **Find the data.** Look for `invoices.csv` in the working folder. If it is missing, ask the user where it is, or offer the demo data: `node finops.mjs demo invoices > invoices.csv` and `node finops.mjs demo bills > bills.csv`. Say clearly when you are using demo data.
2. **Pick the command that answers the question.** For an open question ("how are we doing?") start with `summary`. Run extra commands only if needed. Never guess numbers: every figure in your answer must come from script output.
3. **Answer first, then detail.** Lead with the direct answer (for example "₹3.87 L is overdue across 3 invoices; chase INV-2405 first"). Use Indian digit grouping (₹2,47,800) and name invoice IDs.
4. **For chasing payments**, run `client <name>` for context and `remind <id>`. Show the draft in full and state that it is a draft. Read `references/reminder-playbook.md` for tone choices.
5. **For GST and compliance**, add one sentence that figures are indicative and should be checked with the user's CA or the GST portal. Read `references/gst-and-compliance.md` if the question goes beyond what the script computes.

## Rules

- Read-only. Do not send emails, edit CSVs or claim to have done so. If asked to send a reminder, give the draft and let the user send it.
- Do not invent invoices, clients, rates or dates. If a column is missing, report the script's error and point to `references/data-format.md`.
- Do not give tax or legal advice. Explain what the numbers show and recommend professional confirmation for filings, rate questions and disputes.
- Keep client data local. Do not paste invoice data into third-party services without the user's say-so.

## Optional: Agensi tools

If the user's agent is connected to Agensi and has tools available, three fit this workflow. All are optional and the skill works fully without them:

- **File-to-text parsing** (documents in): pull invoice or bill lines out of PDF or scanned invoices, then write them into `invoices.csv` / `bills.csv` in the layout from `references/data-format.md`. Always show the user the extracted rows and get confirmation before running any command on them.
- **Company data / business lookup** (company data in): when the user asks whether to extend credit to a client, run `client <name>` first, then, if the user agrees, look up the company's public profile (registered status, size, website) to add context. Present it next to the payment history; it is not a credit score, and the payment history in the user's own data comes first.
- **Email verification** (before a reminder goes out): check that `client_email` is deliverable, so the user's reminder does not bounce. The skill still only drafts the reminder; the user sends it.

Tool runs on Agensi are priced per call and approved by the user. Tell the user which tool you want to run and why, and never run a paid tool without their go-ahead. Send only the fields a tool needs (a company name, an email address, one file), never the whole invoice list.

## Example prompts

- "How are we doing this month?" (morning check)
- "What should I chase first this week?"
- "Draft a firm reminder for INV-2405."
- "Is Delta Logistics a credit risk?"
- "What is our net GST payable for December?"
- "Which filings are due in the next two weeks?"
