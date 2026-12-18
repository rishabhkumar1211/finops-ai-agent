// Agent loop with tool calling. Tools are discovered from the MCP server at runtime.
// Providers: "anthropic" (Claude) or any OpenAI-compatible API (Groq, Gemini, OpenRouter...).
import Anthropic from "@anthropic-ai/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const MAX_STEPS = 8;
const SYSTEM = `You are FinOps Assistant, an AI agent for finance and compliance teams.
Use the provided tools to answer questions about invoices, GST and filing deadlines.
Never guess numbers: call a tool. Be concise and show amounts in INR.`;

// Free-tier friendly presets. Model names change over time: override with LLM_MODEL if needed.
const PRESETS = {
  groq: { baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile", keyVar: "GROQ_API_KEY" },
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.0-flash", keyVar: "GEMINI_API_KEY" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free", keyVar: "OPENROUTER_API_KEY" },
};

export function providerName() {
  return (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
}
export function missingKeyMessage() {
  const p = providerName();
  const keyVar = p === "anthropic" ? "ANTHROPIC_API_KEY" : PRESETS[p]?.keyVar;
  if (!keyVar) return `Unknown LLM_PROVIDER "${p}". Use anthropic, groq, gemini or openrouter.`;
  return process.env[keyVar] ? null : `${keyVar} is not set`;
}

let mcp;
async function getMcp() {
  if (mcp) return mcp;
  const serverPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "mcp-server.js");
  const client = new Client({ name: "finops-agent", version: "1.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath] }));
  const { tools } = await client.listTools();
  mcp = { client, tools };
  return mcp;
}

async function callMcpTool(client, name, args, trace) {
  let output;
  try {
    const r = await client.callTool({ name, arguments: args });
    output = r.content.map((c) => c.text ?? "").join("\n");
  } catch (e) {
    output = `Tool error: ${e.message}`;
  }
  trace.push({ tool: name, input: args, output });
  return output;
}

// ---------- Claude (Anthropic) ----------
async function runClaude(history, { client, tools }) {
  const anthropic = new Anthropic();
  const model = process.env.LLM_MODEL || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const claudeTools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const trace = [];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await anthropic.messages.create({ model, max_tokens: 1024, system: SYSTEM, tools: claudeTools, messages });
    messages.push({ role: "assistant", content: res.content });
    if (res.stop_reason !== "tool_use") {
      return { reply: res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"), trace };
    }
    const results = [];
    for (const block of res.content.filter((b) => b.type === "tool_use")) {
      const output = await callMcpTool(client, block.name, block.input, trace);
      results.push({ type: "tool_result", tool_use_id: block.id, content: output });
    }
    messages.push({ role: "user", content: results });
  }
  return { reply: "I couldn't finish within the step limit.", trace };
}

// ---------- OpenAI-compatible (Groq, Gemini, OpenRouter) ----------
async function runOpenAICompatible(history, { client, tools }) {
  const preset = PRESETS[providerName()];
  const baseUrl = process.env.LLM_BASE_URL || preset.baseUrl;
  const model = process.env.LLM_MODEL || preset.model;
  const apiKey = process.env[preset.keyVar];
  const oaTools = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
  const messages = [{ role: "system", content: SYSTEM }, ...history.map((m) => ({ role: m.role, content: m.content }))];
  const trace = [];

  for (let step = 0; step < MAX_STEPS; step++) {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, tools: oaTools, tool_choice: "auto" }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error?.message || `LLM request failed (${resp.status})`);
    const msg = data.choices[0].message;
    messages.push(msg);

    if (!msg.tool_calls?.length) return { reply: msg.content ?? "", trace };

    for (const call of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* keep {} */ }
      const output = await callMcpTool(client, call.function.name, args, trace);
      messages.push({ role: "tool", tool_call_id: call.id, content: output });
    }
  }
  return { reply: "I couldn't finish within the step limit.", trace };
}

export async function runAgent(history) {
  const m = await getMcp();
  return providerName() === "anthropic" ? runClaude(history, m) : runOpenAICompatible(history, m);
}
