# FinOps Desk: AI finance assistant for small businesses

A working prototype of a finance-operations desk for a small Indian business (demo company: *Northwind Supplies Pvt Ltd*).
It tracks receivables, GST and compliance deadlines, and includes an AI assistant that answers questions and drafts payment reminders by calling tools over an **MCP server**.

## Real-world scenario

A finance manager starts the day and needs to know: *who owes us money, what should I chase first, what is our GST position, and what is due soon?*

| Need | Where |
|---|---|
| Cash tied up, overdue amount, collections, GST payable | Dashboard KPIs |
| Invoice list with filters and search | Invoices table |
| How late is the money? | Receivables aging |
| Statutory filings (TDS, GSTR-1, GSTR-3B) | Upcoming compliance |
| "What should I chase first?", "Draft a firm reminder for INV-2407", "Client risk for Delta Logistics" | AI assistant |

## Architecture

```
React dashboard (Vite)
   |-- GET /api/summary, /api/invoices  --> lib/analytics.js + lib/data.js
   '-- POST /api/chat --> agent loop (lib/agent.js: Groq / Gemini / OpenRouter / Claude, tool calling)
                               |
                         MCP client  <--in-memory transport-->  MCP server (lib/mcp.js)
                                                                   '-- 8 tools (lib/tools.js)
```

- **Tools (MCP):** `list_invoices`, `get_invoice`, `get_client_summary`, `receivables_aging`, `calculate_gst`, `gst_summary`, `compliance_deadlines`, `draft_payment_reminder`.
- **Safety by design:** the agent can only read data and draft text. It cannot send email or change records.
- **Same tools over stdio:** `npm run mcp` starts a standard MCP server you can plug into Claude Desktop or any MCP client.
- **Serverless-ready:** `api/*.js` run as Vercel functions; `server/dev.js` mounts the same handlers locally.
- **Demo data:** generated relative to today (see `lib/data.js`), so there are always overdue and upcoming items. Replace it with PostgreSQL/MongoDB queries for real use.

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
- `scripts/finops.mjs`: one self-contained, read-only Node.js 18+ script (no dependencies, about 13 KB) that reads `invoices.csv` / `bills.csv` and prints JSON for summary, aging, client risk, GST, deadlines, reminder drafts and GST maths
- `references/`: CSV format, GST/compliance limits, reminder tone playbook

```bash
npm run package:skill     # builds dist/finops-desk-skill.zip with SKILL.md at the zip root
node skill/finops-desk/scripts/finops.mjs demo invoices > invoices.csv   # try it with sample data
node skill/finops-desk/scripts/finops.mjs summary
```

The skill is read-only: it drafts reminders but never sends email or edits files.

## Production roadmap

Real database, authentication and per-role permissions on the MCP server, audit log of tool calls, send-with-approval for reminders, bank/ERP integrations, RAG over tax circulars.
