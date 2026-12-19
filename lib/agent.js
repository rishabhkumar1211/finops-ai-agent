// Agent loop: LLM + tool calling, with tools discovered from the MCP server at runtime.
// Providers: "anthropic" (Claude) or any OpenAI-compatible API (Groq, Gemini, OpenRouter).
import Anthropic from "@anthropic-ai/sdk";
import { connectMcp } from "./mcp.js";

const MAX_STEPS = 8;
const system = (ds) => `You are FinOps Assistant for ${ds.company || "a small business"} in India. Today is ${ds.todayISO}. You work ONLY on the invoice and bill data the user uploaded (${ds.invoices.length} invoices, ${ds.bills.length} vendor bills).
You help the finance team with receivables, GST and compliance using the provided tools.
Rules: never guess numbers, always call a tool; amounts are in INR (use ₹ and Indian digit grouping);
be concise and lead with the answer; when asked to chase one invoice, call draft_payment_reminder and show the draft;
when asked who to chase or to chase everyone, call chase_list and point the user to the Chase list panel, where they can open each email in their mail app and mark it sent.
For any question about GST or MSME rules (due dates, QRMP, 45-day rule, interest, 43B(h), ITC reversal), call lookup_rules first, answer only from the notes it returns and name their sources. If it returns no notes, say you have no verified note on that and suggest a CA or the GST portal; do not answer rule questions from memory.
You can only read data and draft text. You cannot send emails or change records; say so if asked.
GST/compliance output is indicative, so remind users to verify with their CA or the official portal when relevant.`;

const PRESETS = {
  groq: { baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", keyVar: "GROQ_API_KEY" },
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.0-flash", keyVar: "GEMINI_API_KEY" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free", keyVar: "OPENROUTER_API_KEY" },
};

export const providerName = () => (process.env.LLM_PROVIDER || "groq").toLowerCase();
export function missingKeyMessage() {
  const p = providerName();
  const keyVar = p === "anthropic" ? "ANTHROPIC_API_KEY" : PRESETS[p]?.keyVar;
  if (!keyVar) return `Unknown LLM_PROVIDER "${p}". Use anthropic, groq, gemini or openrouter.`;
  return process.env[keyVar] ? null : `${keyVar} is not set. Add it in the environment variables to enable the AI assistant.`;
}

async function callTool(client, name, args, trace) {
  let output;
  try {
    const r = await client.callTool({ name, arguments: args });
    output = r.content.map((c) => c.text ?? "").join("\n");
  } catch (e) { output = `Tool error: ${e.message}`; }
  trace.push({ tool: name, input: args, output });
  return output;
}

async function runClaude(history, { client, tools }, ds) {
  const anthropic = new Anthropic();
  const model = process.env.LLM_MODEL || "claude-sonnet-5-5";
  const t = tools.map((x) => ({ name: x.name, description: x.description, input_schema: x.inputSchema }));
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const trace = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await anthropic.messages.create({ model, max_tokens: 1500, system: system(ds), tools: t, messages });
    messages.push({ role: "assistant", content: res.content });
    if (res.stop_reason !== "tool_use") return { reply: res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"), trace };
    const results = [];
    for (const b of res.content.filter((x) => x.type === "tool_use"))
      results.push({ type: "tool_result", tool_use_id: b.id, content: await callTool(client, b.name, b.input, trace) });
    messages.push({ role: "user", content: results });
  }
  return { reply: "I couldn't finish within the step limit.", trace };
}

async function runOpenAICompatible(history, { client, tools }, ds) {
  const preset = PRESETS[providerName()];
  const baseUrl = process.env.LLM_BASE_URL || preset.baseUrl;
  const model = process.env.LLM_MODEL || preset.model;
  const oaTools = tools.map((x) => ({ type: "function", function: { name: x.name, description: x.description, parameters: x.inputSchema } }));
  const messages = [{ role: "system", content: system(ds) }, ...history.map((m) => ({ role: m.role, content: m.content }))];
  const trace = [];
  for (let step = 0; step < MAX_STEPS; step++) {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env[preset.keyVar]}` },
      body: JSON.stringify({
        model, messages, tools: oaTools, tool_choice: "auto", max_tokens: 2000,
        ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error?.message || `LLM request failed (${resp.status})`);
    const msg = data.choices[0].message;
    messages.push({ role: msg.role, content: msg.content ?? "", ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}) });
    if (!msg.tool_calls?.length) return { reply: msg.content ?? "", trace };
    for (const call of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* keep {} */ }
      messages.push({ role: "tool", tool_call_id: call.id, content: await callTool(client, call.function.name, args, trace) });
    }
  }
  return { reply: "I couldn't finish within the step limit.", trace };
}

export async function runAgent(history, ds) {
  const mcp = await connectMcp(ds);
  try {
    return providerName() === "anthropic" ? await runClaude(history, mcp, ds) : await runOpenAICompatible(history, mcp, ds);
  } finally { await mcp.client.close().catch(() => {}); }
}
