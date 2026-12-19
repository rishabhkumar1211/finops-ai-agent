// A real MCP server + client wired in-process, created per request around the user's dataset.
// The same tools are exposed over stdio by server/mcp-stdio.js (demo data) for other MCP clients.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { makeTools } from "./tools.js";

export function createMcpServer(ds) {
  const server = new McpServer({ name: "finops-mcp", version: "3.0.0" });
  for (const t of makeTools(ds)) {
    server.tool(t.name, t.description, t.schema, async (args) => ({ content: [{ type: "text", text: JSON.stringify(t.run(args ?? {}), null, 2) }] }));
  }
  return server;
}

export async function connectMcp(ds) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createMcpServer(ds).connect(serverTransport);
  const client = new Client({ name: "finops-agent", version: "3.0.0" });
  await client.connect(clientTransport);
  const { tools } = await client.listTools();
  return { client, tools };
}
