// Standalone MCP server over stdio using the built-in demo dataset, or your own CSV:
//   node server/mcp-stdio.js [invoices.csv] [bills.csv]
// Claude Desktop config: { "mcpServers": { "finops": { "command": "node", "args": ["/path/to/server/mcp-stdio.js", "invoices.csv"] } } }
import fs from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "../lib/mcp.js";
import { buildDataset, demoBase } from "../lib/core.js";
import { importCsvText } from "../lib/csv.js";

const [invPath, billPath] = process.argv.slice(2);
let base = demoBase();
if (invPath) {
  const inv = importCsvText(fs.readFileSync(invPath, "utf8"), "invoices");
  if (inv.fatal) { console.error(inv.fatal); process.exit(1); }
  const bills = billPath ? importCsvText(fs.readFileSync(billPath, "utf8"), "bills") : { records: [] };
  base = { invoices: inv.records, bills: bills.records || [], company: "" };
}
await createMcpServer(buildDataset(base)).connect(new StdioServerTransport());
