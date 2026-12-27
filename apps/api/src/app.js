import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import morgan from 'morgan';
import { env } from './config/env.js';
import { getDatabaseStatus } from './database/connection.js';
import { PrismaSessionStore } from './database/sessionStore.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRouter from './modules/auth/auth.routes.js';
import workspaceRouter from './modules/workspaces/workspace.routes.js';
import teamRouter from './modules/teams/team.routes.js';
import issueRouter from './modules/issues/issue.routes.js';
import labelRouter from './modules/labels/label.routes.js';
import commentRouter from './modules/comments/comment.routes.js';
import projectRouter from './modules/projects/project.routes.js';
import viewRouter from './modules/views/view.routes.js';
import notificationRouter from './modules/notifications/notification.routes.js';
import apiKeyRouter from './modules/apiKeys/apiKey.routes.js';
import mcpRouter from './modules/mcp/mcp.routes.js';
import githubRouter from './modules/integrations/github/github.routes.js';

const app = express();

// Enable trust proxy for cloud hosting reverse proxies (Render, Cloudflare, AWS)
if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Security headers
app.use(
  helmet({
    contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
  })
);

// CORS configuration
app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type', 'Authorization', 'X-Requested-With', 'X-Workspace-Id',
      'X-Github-Browser-Key', 'X-Github-Picker',
    ],
  })
);

// Body parsers
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Server-managed sessions, stored in PostgreSQL
const sessionConfig = {
  store: new PrismaSessionStore(),
  name: env.SESSION_COOKIE_NAME,
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAME_SITE || (env.NODE_ENV === 'production' ? 'none' : 'lax'),
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
};

app.use(session(sessionConfig));

// Production cookies are SameSite=None, so browsers attach them to cross-site form posts.
// Browsers always send Origin on those requests. Servers (GitHub, MCP clients) do not send one.
app.use((req, res, next) => {
  const { origin } = req.headers;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !origin || req.headers.authorization) {
    return next();
  }
  if (origin === new URL(env.WEB_ORIGIN).origin) return next();
  res.status(403).json({
    error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This request came from another site.', details: [] },
  });
});

// Request logging in non-test environments
if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Health check handler
const healthCheck = (req, res) => {
  const dbStatus = getDatabaseStatus();
  const isHealthy = dbStatus === 'connected' || env.NODE_ENV === 'test';

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    service: 'orbital-api',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    database: {
      status: dbStatus,
    },
  });
};

// Root & Versioned health check endpoints
app.get('/health', healthCheck);
app.get('/api/v1/health', healthCheck);

// API v1 base router
const v1Router = express.Router();
v1Router.get('/', (req, res) => {
  res.json({
    message: 'Orbital REST API v1',
    status: 'online',
    documentation: 'See TECHNICAL_ARCHITECTURE.md',
  });
});

// Mount module routes
v1Router.use('/auth', authRouter);
v1Router.use('/workspaces', workspaceRouter);
v1Router.use('/teams', teamRouter);
v1Router.use('/issues', issueRouter);
v1Router.use('/labels', labelRouter);
v1Router.use('/comments', commentRouter);
v1Router.use('/projects', projectRouter);
v1Router.use('/saved-views', viewRouter);
v1Router.use('/notifications', notificationRouter);
v1Router.use('/api-keys', apiKeyRouter);
v1Router.use('/mcp', mcpRouter);
v1Router.use('/integrations/github', githubRouter);

app.use('/api/v1', v1Router);

// 404 & Centralized Error Handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
