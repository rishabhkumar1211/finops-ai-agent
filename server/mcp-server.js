// MCP server: exposes company "systems" (invoices, GST, compliance calendar) as tools
// so any MCP-capable AI agent can use them in a controlled, read-only way.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { invoices, complianceCalendar } from "./data.js";

const server = new McpServer({ name: "finops-mcp", version: "1.0.0" });
const asText = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });

server.tool(
  "calculate_gst",
  "Calculate GST for a base amount at a given rate. Returns GST amount and total.",
  { amount: z.number().positive(), rate: z.number().min(0).max(28) },
  async ({ amount, rate }) => {
    const gst = +(amount * rate / 100).toFixed(2);
    return asText({ amount, rate, gst, total: +(amount + gst).toFixed(2), cgst: +(gst / 2).toFixed(2), sgst: +(gst / 2).toFixed(2) });
  }
);

server.tool(
  "get_invoice",
  "Look up a single invoice by its ID (e.g. INV-1002).",
  { id: z.string() },
  async ({ id }) => {
    const inv = invoices.find((i) => i.id.toLowerCase() === id.toLowerCase());
    return inv ? asText(inv) : asText({ error: `Invoice ${id} not found` });
  }
);

server.tool(
  "list_invoices",
  "List invoices, optionally filtered by status (paid, pending, overdue) and/or client name.",
  { status: z.enum(["paid", "pending", "overdue"]).optional(), client: z.string().optional() },
  async ({ status, client }) => {
    let rows = invoices;
    if (status) rows = rows.filter((i) => i.status === status);
    if (client) rows = rows.filter((i) => i.client.toLowerCase().includes(client.toLowerCase()));
    return asText({ count: rows.length, totalAmount: rows.reduce((s, i) => s + i.amount, 0), invoices: rows });
  }
);

server.tool(
  "get_compliance_deadlines",
  "Get recurring compliance filing deadlines (GST returns, TDS). Optionally pass a month number 1-12 and year to get exact dates.",
  { month: z.number().int().min(1).max(12).optional(), year: z.number().int().optional() },
  async ({ month, year }) => {
    const out = complianceCalendar.map((c) => ({
      ...c,
      ...(month && year ? { dueDate: `${year}-${String(month).padStart(2, "0")}-${String(c.dueDay).padStart(2, "0")}` } : {}),
    }));
    return asText(out);
  }
);

await server.connect(new StdioServerTransport());
