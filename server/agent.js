// Agent loop: Claude + tool calling, with tools discovered from the MCP server at runtime.
import Anthropic from "@anthropic-ai/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const MAX_STEPS = 8;
const SYSTEM = `You are FinOps Assistant, an AI agent for finance and compliance teams.
Use the provided tools to answer questions about invoices, GST and filing deadlines.
Never guess numbers: call a tool. Be concise and show amounts in INR.`;

let mcp;
async function getMcp() {
  if (mcp) return mcp;
  const serverPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "mcp-server.js");
  const client = new Client({ name: "finops-agent", version: "1.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath] }));
  const { tools } = await client.listTools();
  mcp = { client, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) };
  return mcp;
}

export async function runAgent(history) {
  const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY
  const { client, tools } = await getMcp();
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const trace = [];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await anthropic.messages.create({ model: MODEL, max_tokens: 1024, system: SYSTEM, tools, messages });
    messages.push({ role: "assistant", content: res.content });

    if (res.stop_reason !== "tool_use") {
      const reply = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
      return { reply, trace };
    }

    const results = [];
    for (const block of res.content.filter((b) => b.type === "tool_use")) {
      let output;
      try {
        const r = await client.callTool({ name: block.name, arguments: block.input });
        output = r.content.map((c) => c.text ?? "").join("\n");
      } catch (e) {
        output = `Tool error: ${e.message}`;
      }
      trace.push({ tool: block.name, input: block.input, output });
      results.push({ type: "tool_result", tool_use_id: block.id, content: output });
    }
    messages.push({ role: "user", content: results });
  }
  return { reply: "I couldn't finish within the step limit.", trace };
}
