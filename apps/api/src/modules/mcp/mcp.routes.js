import express from "express";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { createOrbitalMcpServer } from './mcpServer.js';
import { requireAuth } from "../../middleware/auth.js";
import { createServiceAdapter } from "./serviceAdapter.js";

const router = express.Router();
// shortcut: in-memory SSE sessions assume a single API instance; switch to sticky sessions or a shared store when scaling horizontally.
const activeSessions = new Map();

router.use(requireAuth);

router.get("/sse", async (req, res, next) => {
  try {
    const transport = new SSEServerTransport("/api/v1/mcp/messages", res);
    const client = createServiceAdapter(req.user);
    const server = createOrbitalMcpServer({ client });

    activeSessions.set(transport.sessionId, { server, transport, userId: req.user.id });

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

    if (session.userId !== req.user.id) {
      return res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: "You do not have permission to access this MCP session.",
        },
      });
    }

    await session.transport.handlePostMessage(req, res, req.body);
  } catch (err) {
    next(err);
  }
});

export default router;
