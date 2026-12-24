#!/usr/bin/env node
import 'dotenv/config';
import { parseArgs } from 'util';
import http from 'http';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { OrbitalClient } from '../src/client.js';
import { createOrbitalMcpServer } from '../src/server.js';

const options = {
  help: { type: 'boolean', short: 'h' },
  transport: { type: 'string', default: 'stdio' },
  port: { type: 'string', default: '3001' },
  'api-url': { type: 'string' },
  'api-key': { type: 'string' },
};

let args;
try {
  args = parseArgs({ options, allowPositionals: true }).values;
} catch (err) {
  console.error(`Argument error: ${err.message}`);
  process.exit(1);
}

if (args.help) {
  console.log(`
Orbital Model Context Protocol (MCP) Server

Usage:
  orbital-mcp [options]

Options:
  -h, --help            Show this help text
  --transport <mode>    Transport mode: 'stdio' (default) or 'sse'
  --port <port>         Port for SSE server (default: 3001)
  --api-url <url>       Orbital REST API URL (default: ORBITAL_API_URL or http://localhost:5000/api/v1)
  --api-key <key>       Personal API Key (default: ORBITAL_API_KEY)

Environment Variables:
  ORBITAL_API_KEY       Personal API key (format: orb_...)
  ORBITAL_API_URL       API Base URL (e.g. http://localhost:5000/api/v1)

Claude Desktop Configuration (claude_desktop_config.json):
  {
    "mcpServers": {
      "orbital": {
        "command": "node",
        "args": ["${process.argv[1].replace(/\\/g, '/')}"],
        "env": {
          "ORBITAL_API_KEY": "orb_your_api_key_here",
          "ORBITAL_API_URL": "http://localhost:5000/api/v1"
        }
      }
    }
  }

Cursor IDE Configuration (.cursor/mcp.json):
  {
    "mcpServers": {
      "orbital": {
        "command": "node",
        "args": ["${process.argv[1].replace(/\\/g, '/')}"],
        "env": {
          "ORBITAL_API_KEY": "orb_your_api_key_here"
        }
      }
    }
  }
`);
  process.exit(0);
}

const apiKey = args['api-key'] || process.env.ORBITAL_API_KEY;
const apiUrl = args['api-url'] || process.env.ORBITAL_API_URL || 'http://localhost:5000/api/v1';

if (!apiKey) {
  console.error(
    'Error: Personal API key is missing. Pass --api-key <key> or set the ORBITAL_API_KEY environment variable.\n' +
    'Generate an API key in Orbital Settings -> API Keys & MCP.'
  );
  process.exit(1);
}

const client = new OrbitalClient({
  baseUrl: apiUrl,
  apiKey,
});

const transportMode = (args.transport || 'stdio').toLowerCase();

if (transportMode === 'stdio') {
  const server = createOrbitalMcpServer({ client });
  const transport = new StdioServerTransport();

  await server.connect(transport);

  // Clean shutdown
  const shutdown = async () => {
    try {
      await server.close();
    } catch {
      // ignore
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} else if (transportMode === 'sse') {
  const port = parseInt(args.port, 10) || 3001;
  const sessions = new Map();

  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    // Enable CORS for allowed web client origin
    const corsOrigin = process.env.ORBITAL_CORS_ORIGIN || 'http://localhost:5173';
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === '/sse' && req.method === 'GET') {
      const server = createOrbitalMcpServer({ client });
      const transport = new SSEServerTransport('/messages', res);
      sessions.set(transport.sessionId, { server, transport });

      res.on('close', () => {
        sessions.delete(transport.sessionId);
        server.close().catch(() => {});
      });

      await server.connect(transport);
    } else if (url.pathname === '/messages' && req.method === 'POST') {
      const sessionId = url.searchParams.get('sessionId');
      const session = sessions.get(sessionId);

      if (!session) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Session not found or expired' }));
        return;
      }

      await session.transport.handlePostMessage(req, res);
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found. SSE endpoint is at /sse' }));
    }
  });

  httpServer.listen(port, '127.0.0.1', () => {
    console.error(`Orbital MCP SSE server listening on http://localhost:${port}/sse (connected to ${apiUrl})`);
  });
} else {
  console.error(`Unknown transport mode: ${transportMode}. Use 'stdio' or 'sse'.`);
  process.exit(1);
}

