---
name: finops-desk
description: Runs a small-business finance desk from invoice and bill CSV files: receivables aging, who to chase first, client payment risk, monthly GST position, TDS/GSTR filing deadlines, GST calculations and ready-to-review payment reminder drafts. Use when the user asks about overdue invoices, cash owed, GST payable, compliance dates or wants a payment reminder written.
summary: Ask plain-English questions about your invoices. Get overdue lists, aging, client risk, GST payable, filing deadlines and reminder drafts, all from your own CSV files. Read-only.
version: 1.0.0
tags: [finance, accounting, gst, india, invoices, receivables, compliance]
keywords: [accounts receivable, overdue invoices, GST, GSTR-3B, TDS, payment reminder, aging report, small business]
use_cases:
  - Morning check: what is overdue and who should I chase first?
  - Monthly GST position before filing
  - Draft a polite or firm payment reminder for one invoice
  - Check a client's payment behaviour before extending more credit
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

If the user's agent is connected to Agensi and has tools available, two fit this workflow well. Both are optional and the skill works without them:

- **Email verification** before the user sends a reminder, so reminders do not bounce.
- **File-to-text parsing** to pull invoice lines out of PDF invoices, then write them into `invoices.csv` in the layout from `references/data-format.md`. Always show the user the extracted rows for confirmation first.

Tool use on Agensi is approved by the user per call. Never call a paid tool without asking.

## Example prompts

- "What should I chase first this week?"
- "Draft a firm reminder for INV-2405."
- "Is Delta Logistics a credit risk?"
- "What is our net GST payable for December?"
- "Which filings are due in the next two weeks?"
