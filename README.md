# FinOps AI Agent

An AI agent for finance and compliance teams, built with **Node.js, React and the Claude API**.
Ask questions in plain English; the agent decides which tools to call, reads the results and answers.

## How it works

```
React chat UI  ->  Express API  ->  Agent loop (Claude tool calling)  ->  MCP server (stdio)
                                                                              |
                                                       invoices, GST calculator, compliance calendar
```

- **MCP server** (`server/mcp-server.js`): exposes read-only tools (`calculate_gst`, `get_invoice`, `list_invoices`, `get_compliance_deadlines`) so the agent can work with company data safely.
- **Agent loop** (`server/agent.js`): discovers tools from the MCP server at runtime, sends them to Claude, executes `tool_use` calls through MCP and feeds results back until Claude gives a final answer (max 8 steps).
- **React client** (`client/`): chat UI that also shows each tool call for transparency.

## Run it

```bash
npm run install:all
cp .env.example .env      # add your ANTHROPIC_API_KEY
npm run dev               # API on :4000, UI on :5173
npm run test:mcp          # checks the MCP server without an API key
```

## Example questions
- Which invoices are overdue and what is the total?
- Calculate GST on 48,000 at 12%
- When is GSTR-3B due in January 2027?

## Next steps
- Replace mock data with PostgreSQL/MongoDB
- Add RAG over tax documents (pgvector)
- Auth and per-tool permissions on the MCP server
- Streaming responses
