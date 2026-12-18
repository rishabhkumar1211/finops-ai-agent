// Quick check that the MCP server works without needing an API key.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const serverPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "mcp-server.js");
const client = new Client({ name: "test", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath] }));
const { tools } = await client.listTools();
console.log("Tools:", tools.map((t) => t.name).join(", "));
const gst = await client.callTool({ name: "calculate_gst", arguments: { amount: 10000, rate: 18 } });
console.log("calculate_gst:", gst.content[0].text);
const overdue = await client.callTool({ name: "list_invoices", arguments: { status: "overdue" } });
console.log("overdue:", overdue.content[0].text.slice(0, 120), "...");
await client.close();
