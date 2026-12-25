import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerOrbitalTools } from '../../../../mcp/src/tools.js';

export function createOrbitalMcpServer({ client, name = 'orbital', version = '1.0.0' }) {
  const server = new McpServer({
    name,
    version,
  });

  registerOrbitalTools(server, client);

  return server;
}

