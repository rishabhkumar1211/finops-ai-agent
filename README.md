# FinOps Desk: AI finance assistant for small businesses

A working prototype of a finance-operations desk for a small Indian business (demo company: *Northwind Supplies Pvt Ltd*).
It tracks receivables, GST and compliance deadlines, and includes an AI assistant that answers questions and drafts payment reminders by calling tools over an **MCP server**.

## What it does

Upload an export of your sales invoices (and optionally vendor bills) from Tally, Zoho Books, Vyapar, Busy or Excel. FinOps Desk then gives you:

| Question | Where |
|---|---|
| How much money is owed, how much is overdue, what came in this month? | Dashboard figures |
| Which invoices, from whom, how late? | Searchable invoice table |
| How old is the unpaid money? | Receivables aging |
| What is my GST position and what is due soon? | GST figure and compliance dates |
| Who do I chase today, and with what email? | Chase list: one escalating email per late client (friendly, firm, final notice), open in your mail app, mark as sent |
| "What should I chase first?", "Draft a firm reminder for INV-2407", "Is Delta Logistics a credit risk?" | AI assistant |
| "Can I charge interest on a 60-day-late payment?", "When is quarterly GSTR-3B due in Delhi?" | AI assistant, answering from sourced GST/MSME notes |

**Your data, not demo data.** Files are parsed in the browser (CSV or .xlsx, up to 5 MB). Column names from common accounting exports are recognised automatically (customer / party name, invoice date, taxable value, GST % or split CGST/SGST/IGST, balance due and many more), report title rows above the header are skipped, void and draft invoices are left out, dates in DD/MM/YYYY are understood, and rows that cannot be read are listed instead of silently dropped. Partial payments are supported through a balance column. A "Try with demo data" button is there for a quick look, and `examples/` contains sample files you can upload.

**Privacy.** The dashboard is computed locally and nothing is saved on a server. When you ask the AI assistant something, the uploaded data is sent with that request to the AI provider you configured (Groq, Gemini, OpenRouter or Anthropic) so it can answer. Do not upload data you are not comfortable sharing with that provider. The app code does not store or log the data; your hosting platform may log request metadata.

**Collections.** The Chase list groups overdue invoices by client and drafts one email each, escalating with lateness and with unanswered reminders. Add your UPI/bank details and, if you are Udyam-registered as micro or small, your Udyam number so firm reminders cite the MSMED Act 45-day rule. "Open in email" hands the draft to your own mail app; nothing is sent from the server. "Mark sent" keeps each client to one reminder a week (remembered in your browser).

**Rules with sources.** GST and MSME rule questions are answered from `lib/knowledge.js`, a small curated set of notes (monthly and QRMP due dates, 22nd/24th states, extensions, MSME 45-day rule, Section 43B(h), 180-day ITC reversal), each with official sources and a "checked" date, retrieved by keyword. The assistant is told to answer rule questions only from these notes and to say so when none applies, instead of answering from memory. Re-check the notes every quarter.

**Limits today.** No credit notes, multi-currency, or HSN-based GST rates; GST and compliance dates are indicative. The assistant cannot send email or change records.

## Architecture

```
Browser: upload CSV/XLSX -> lib/csv.js (validate) -> lib/core.js (dashboard, computed locally)
   '-- POST /api/chat { messages, data } --> validate (lib/sanitize.js)
          --> agent loop (lib/agent.js: Groq / Gemini / OpenRouter / Claude, tool calling)
                 --> MCP client <--in-memory--> MCP server over THIS dataset (lib/mcp.js)
                          '-- 10 read-only tools (lib/tools.js)
```

- **Tools (MCP):** `list_invoices`, `get_invoice`, `get_client_summary`, `receivables_aging`, `calculate_gst`, `gst_summary`, `compliance_deadlines` (monthly or QRMP, by state), `draft_payment_reminder`, `chase_list`, `lookup_rules`.
- **Same tools over stdio:** `node server/mcp-stdio.js [invoices.csv|.xlsx] [bills.csv|.xlsx]` runs a standard MCP server on your own CSV for Claude Desktop or any MCP client.
- **Serverless-ready:** `api/*.js` run as Vercel functions; `server/dev.js` mounts the same handlers locally.

## Run locally

```bash
npm run install:all
cp .env.example .env     # set GROQ_API_KEY (or another provider)
npm run dev              # API :4000, UI :5173
npm test                 # offline smoke test (mock LLM)
```

## Deploy to Vercel

1. Push this repo to GitHub (already done if you are reading this there).
2. On vercel.com: **Add New → Project → Import** the repo. Leave the framework as "Other"; `vercel.json` sets the build.
3. Add environment variables: `LLM_PROVIDER=groq`, `GROQ_API_KEY=<your key>` (optionally `LLM_MODEL`).
4. Deploy. The dashboard works without a key; the assistant needs one.

## Providers

| Provider | `LLM_PROVIDER` | Key |
|---|---|---|
| Groq (default, free tier) | `groq` | `GROQ_API_KEY` |
| Google Gemini | `gemini` | `GEMINI_API_KEY` |
| OpenRouter | `openrouter` | `OPENROUTER_API_KEY` |
| Claude | `anthropic` | `ANTHROPIC_API_KEY` |

Free-tier model names change; override with `LLM_MODEL` if a default is retired.

## Also available as an agent skill

The same finance workflow ships as a [SKILL.md](https://www.agensi.io/learn/skill-md-format-reference) skill in `skill/finops-desk/`, so it can run inside Claude Code, Codex, Cursor and other agents that support skills, and be listed on skill marketplaces such as Agensi.

- `SKILL.md`: instructions, requirements and rules for the buyer's agent
- `scripts/finops.mjs`: Node.js 18+ CLI with no dependencies and no network calls. It reads the user's own exports as they come out of Tally, Zoho Books, Vyapar, Busy or Excel (CSV or .xlsx, title rows, DD/MM/YYYY and Excel dates, split CGST/SGST/IGST, partial balances, void invoices) and prints JSON for check, summary, aging, client risk, GST, deadlines (monthly or QRMP), reminder drafts, a collections run (`chase` / `record-sent`, with a `chase-log.csv` so nobody is chased twice) and sourced rule lookups (`ask`). The buyer's agent sends collection emails through the buyer's own email connector, only after the buyer approves them
- `scripts/lib/`: the same importer, analytics and rule notes as the web app (`lib/csv.js`, `lib/core.js`, `lib/xlsx.js`, `lib/knowledge.js`), copied by `npm run sync:skill`; `npm test` fails if the copies drift
- `references/`: recognised columns and best exports per tool, GST/compliance limits, reminder tone playbook

```bash
npm run package:skill     # syncs lib/ and builds dist/finops-desk-skill.zip with SKILL.md at the zip root
node skill/finops-desk/scripts/finops.mjs check --invoices examples/sample-sales-register.csv   # what was read, and any warnings
node skill/finops-desk/scripts/finops.mjs summary --invoices examples/sample-sales-register.csv --bills examples/sample-purchase-register.csv
```

The script never sends email and never edits the user's exports; the only file it writes is `chase-log.csv`, on `record-sent`.

## Roadmap

Persistent storage with login, live sync with Zoho Books / Tally, sending reminders from the web app through a connected mailbox (with a server-side log), more sourced rule notes (blocked credits, e-invoicing), credit notes and HSN-based GST rates, GSTR-2B reconciliation, audit log of tool calls.
