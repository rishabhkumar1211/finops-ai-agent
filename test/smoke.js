// Offline tests: importer edge cases, validation, tools on uploaded data, and the full agent loop against a mock LLM.
import http from "node:http";
import assert from "node:assert";
import { importCsvText, parseDate, num, TEMPLATES } from "../lib/csv.js";
import { buildDataset, dashboard, demoBase } from "../lib/core.js";
import { sanitizeBase } from "../lib/sanitize.js";
import { makeTools } from "../lib/tools.js";

// --- importer ---
assert.equal(parseDate("05/12/2026"), "2026-12-05"); assert.equal(parseDate("5-Dec-2026"), "2026-12-05"); assert.equal(parseDate("31/02/2026"), null);
assert.equal(num("₹1,25,000"), 125000); assert.ok(Number.isNaN(num("abc")));
const csv = `Voucher No,Party Name,Date,Invoice Amount,GST %,Payment Terms,Balance Due,Status
T-1,Sharma Stores,01/11/2026,"1,18,000",18,30,"1,18,000",
T-2,Sharma Stores,10/12/2026,59000,18,15,"20,000",
T-3,Verma & Sons,15/10/2026,23600,18,30,0,Paid
T-4,,01/12/2026,1000,18,30,,
T-5,Gupta Mart,notadate,1000,18,30,,`;
const imp = importCsvText(csv, "invoices");
assert.equal(imp.records.length, 3); assert.equal(imp.skipped.length, 2);
assert.equal(imp.records[0].amount, 100000); assert.equal(imp.records[1].outstanding, 20000); assert.equal(imp.records[2].paid, true);
assert.ok(importCsvText("a,b\n1,2", "invoices").fatal.includes("Could not find column"));
assert.equal(importCsvText(TEMPLATES.invoices, "invoices").records.length, 2);

// --- dataset + validation ---
const ds = buildDataset({ invoices: imp.records, bills: [] }, new Date(2026, 11, 19));
assert.equal(dashboard(ds).kpis.overdueCount, 1); assert.equal(dashboard(ds).kpis.outstanding, 138000);
assert.ok(sanitizeBase({ invoices: imp.records, bills: [] }).base);
assert.ok(sanitizeBase({ invoices: [{ id: "x" }] }).error); assert.ok(sanitizeBase({ invoices: [] }).error);
const demo = buildDataset(demoBase());
const tools = Object.fromEntries(makeTools(demo).map((t) => [t.name, t]));
assert.ok(tools.list_invoices.run({ status: "overdue" }).count > 0);
assert.equal(tools.draft_payment_reminder.run({ invoiceId: "INV-2401" }).error, "INV-2401 is already paid");
const chase = tools.chase_list.run({});
assert.ok(chase.ready.length > 0 && chase.ready.every((r) => r.invoices.length && r.subject && r.body.includes("Total outstanding")));
assert.equal(tools.lookup_rules.run({ question: "QRMP GSTR-3B due date in Gujarat" }).notes[0].id.startsWith("qrmp"), true);
assert.equal(tools.lookup_rules.run({ question: "gst rate on shoes" }).notes.length, 0);
assert.ok(tools.compliance_deadlines.run({ filer: "quarterly", state: "Delhi", count: 12 }).deadlines.some((d) => d.filing === "GSTR-3B (quarterly)" && d.dueDate.endsWith("-24")));

// --- chat endpoint with mock LLM ---
const srv = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const body = JSON.parse(b), last = body.messages.at(-1);
    assert.ok(body.messages[0].content.includes("invoices"), "system prompt carries dataset size");
    const msg = last.role === "tool" ? { role: "assistant", content: "DONE: " + last.content.slice(0, 40).replace(/\s+/g, " ") }
      : { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "receivables_aging", arguments: "{}" } }] };
    res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ choices: [{ message: msg }] }));
  });
});
await new Promise((r) => srv.listen(0, r));
Object.assign(process.env, { LLM_PROVIDER: "groq", GROQ_API_KEY: "test", LLM_BASE_URL: `http://localhost:${srv.address().port}` });
const call = (h, req) => new Promise((resolve) => { const res = { status(c) { this.code = c; return this; }, json(o) { resolve({ code: this.code, body: o }); } }; h(req, res); });
const { default: chat } = await import("../api/chat.js");
const { default: health } = await import("../api/health.js");
assert.equal((await call(health, {})).body.ai.ready, true);
const ok = await call(chat, { method: "POST", body: { messages: [{ role: "user", content: "aging?" }], data: { invoices: imp.records, bills: [], company: "Test Co" } } });
assert.equal(ok.code, 200); assert.equal(ok.body.trace[0].tool, "receivables_aging"); assert.ok(ok.body.reply.startsWith("DONE"));
assert.equal((await call(chat, { method: "POST", body: { messages: [{ role: "user", content: "hi" }] } })).code, 400);
assert.equal((await call(chat, { method: "POST", body: { messages: [{ role: "user", content: "hi" }], data: { invoices: [{ id: "x" }] } } })).code, 400);
console.log("all tests passed");
process.exit(0);
