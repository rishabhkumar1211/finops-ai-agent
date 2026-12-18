// A real MCP server + client, wired in-process (works on serverless). The same tools are also
// exposed over stdio in server/mcp-stdio.js so Claude Desktop or any MCP client can use them.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { tools } from "./tools.js";

export function createMcpServer() {
  const server = new McpServer({ name: "finops-mcp", version: "2.0.0" });
  for (const t of tools) {
    server.tool(t.name, t.description, t.schema, async (args) => ({
      content: [{ type: "text", text: JSON.stringify(t.run(args ?? {}), null, 2) }],
    }));
  }
  return server;
}

let cached;
export async function getMcpClient() {
  if (cached) return cached;
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createMcpServer().connect(serverTransport);
  const client = new Client({ name: "finops-agent", version: "2.0.0" });
  await client.connect(clientTransport);
  const { tools: listed } = await client.listTools();
  cached = { client, tools: listed };
  return cached;
}
