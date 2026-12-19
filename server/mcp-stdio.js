// Standalone MCP server over stdio using the built-in demo dataset, or your own CSV / .xlsx export:
//   node server/mcp-stdio.js [invoices.csv|.xlsx] [bills.csv|.xlsx]
// Claude Desktop config: { "mcpServers": { "finops": { "command": "node", "args": ["/path/to/server/mcp-stdio.js", "invoices.csv"] } } }
import fs from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "../lib/mcp.js";
import { buildDataset, demoBase } from "../lib/core.js";
import { importTable, parseCsv } from "../lib/csv.js";
import { readXlsx } from "../lib/xlsx.js";

const [invPath, billPath] = process.argv.slice(2);
let base = demoBase();
if (invPath) {
  const table = (f) => (f.toLowerCase().endsWith(".xlsx") ? readXlsx(fs.readFileSync(f)) : parseCsv(fs.readFileSync(f, "utf8")));
  const inv = importTable(table(invPath), "invoices");
  if (inv.fatal) { console.error(inv.fatal); process.exit(1); }
  for (const w of inv.warnings) console.error(`warning: ${w}`);
  const bills = billPath ? importTable(table(billPath), "bills") : { records: [] };
  base = { invoices: inv.records, bills: bills.records || [], company: "" };
}
await createMcpServer(buildDataset(base)).connect(new StdioServerTransport());
