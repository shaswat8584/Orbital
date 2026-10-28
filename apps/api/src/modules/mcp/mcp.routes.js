import express from "express";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { createOrbitalMcpServer } from './mcpServer.js';
import { requireAuth } from "../../middleware/auth.js";
import { createServiceAdapter } from "./serviceAdapter.js";

const router = express.Router();
const activeSessions = new Map();

router.use(requireAuth);

router.get("/sse", async (req, res, next) => {
  try {
    const transport = new SSEServerTransport("/api/v1/mcp/messages", res);
    const client = createServiceAdapter(req.user);
    const server = createOrbitalMcpServer({ client });

    activeSessions.set(transport.sessionId, { server, transport });

    res.on("close", () => {
      activeSessions.delete(transport.sessionId);
      server.close().catch(() => {});
    });

    await server.connect(transport);
  } catch (err) {
    next(err);
  }
});

router.post("/messages", async (req, res, next) => {
  try {
    const sessionId = req.query.sessionId;
    const session = activeSessions.get(sessionId);

    if (!session) {
      return res.status(404).json({
        error: {
          code: "SESSION_NOT_FOUND",
          message:
            "MCP session not found or has expired. Please reconnect to /api/v1/mcp/sse.",
        },
      });
    }

    await session.transport.handlePostMessage(req, res);
  } catch (err) {
    next(err);
  }
});

export default router;
