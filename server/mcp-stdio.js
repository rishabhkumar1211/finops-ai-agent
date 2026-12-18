// Standalone MCP server over stdio, e.g. for Claude Desktop:
//   { "mcpServers": { "finops": { "command": "node", "args": ["/path/to/server/mcp-stdio.js"] } } }
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "../lib/mcp.js";

await createMcpServer().connect(new StdioServerTransport());
