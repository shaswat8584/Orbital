import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { getDatabaseStatus } from './database/connection.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

const app = express();

// Security headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

// Body parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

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
    documentation: 'See docs/TECHNICAL_ARCHITECTURE.md',
  });
});

app.use('/api/v1', v1Router);

// 404 & Centralized Error Handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
