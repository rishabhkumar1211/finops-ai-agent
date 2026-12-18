// Offline smoke test: real MCP tools + agent loop against a mock OpenAI-compatible LLM.
import http from "node:http";
import assert from "node:assert";

const srv = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const last = JSON.parse(b).messages.at(-1);
    const msg = last.role === "tool"
      ? { role: "assistant", content: "DONE: " + last.content.slice(0, 40).replace(/\s+/g, " ") }
      : { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "receivables_aging", arguments: "{}" } }] };
    res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ choices: [{ message: msg }] }));
  });
});
await new Promise((r) => srv.listen(0, r));
process.env.LLM_PROVIDER = "groq"; process.env.GROQ_API_KEY = "test";
process.env.LLM_BASE_URL = `http://localhost:${srv.address().port}`;

const call = (handler, req) => new Promise((resolve) => {
  const res = { status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, body: o }); } };
  handler(req, res);
});
const { default: chat } = await import("../api/chat.js");
const { default: summary } = await import("../api/summary.js");
const { default: invoices } = await import("../api/invoices.js");

const s = await call(summary, {}); assert.equal(s.code, 200); assert.ok(s.body.kpis.outstanding > 0); assert.equal(s.body.ai.ready, true);
const i = await call(invoices, { query: { status: "overdue" } }); assert.ok(i.body.invoices.every((x) => x.status === "overdue"));
const c = await call(chat, { method: "POST", body: { messages: [{ role: "user", content: "aging?" }] } });
assert.equal(c.code, 200); assert.equal(c.body.trace[0].tool, "receivables_aging"); assert.ok(c.body.reply.startsWith("DONE"));
const bad = await call(chat, { method: "POST", body: {} }); assert.equal(bad.code, 400);
console.log("smoke test passed:", { overdue: i.body.count, trace: c.body.trace.map((t) => t.tool) });
process.exit(0);
