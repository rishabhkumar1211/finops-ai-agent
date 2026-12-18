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
cp .env.example .env      # pick LLM_PROVIDER and add that provider's API key
npm run dev               # API on :4000, UI on :5173
npm run test:mcp          # checks the MCP server without an API key
```

## LLM providers (free options included)

Set `LLM_PROVIDER` in `.env`:

| Provider | Value | Key variable | Free key from |
|---|---|---|---|
| Claude | `anthropic` | `ANTHROPIC_API_KEY` | console.anthropic.com |
| Groq | `groq` | `GROQ_API_KEY` | console.groq.com |
| Google Gemini | `gemini` | `GEMINI_API_KEY` | aistudio.google.com |
| OpenRouter | `openrouter` | `OPENROUTER_API_KEY` | openrouter.ai |

Groq, Gemini and OpenRouter are used through their OpenAI-compatible APIs. Free-tier model names change, so set `LLM_MODEL` if a default is retired.

## Example questions
- Which invoices are overdue and what is the total?
- Calculate GST on 48,000 at 12%
- When is GSTR-3B due in January 2027?

## Next steps
- Replace mock data with PostgreSQL/MongoDB
- Add RAG over tax documents (pgvector)
- Auth and per-tool permissions on the MCP server
- Streaming responses
