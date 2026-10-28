# Orbital Production Deployment & Operations Guide

This document details the production configuration, security verification, backup operations, and rollback procedures for the Orbital project management platform.

---

## 1. Production Architecture Overview

Orbital is architected as a modern MERN monorepo:
- **Frontend (`apps/web`)**: React 18 SPA built with Vite and TailwindCSS, compiling into static assets served via reverse proxy (Nginx, Caddy, Cloudflare Pages, or AWS S3/CloudFront).
- **Backend API (`apps/api`)**: Node.js 20+ Express REST API running with persistent session store via `connect-mongo`.
- **Database**: MongoDB 7.0+ Replica Set with compound indexes ensuring atomic sequence incrementation and workspace isolation.

---

## 2. Environment Configuration

All production deployments require the following environment variables:

| Variable | Description | Production Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Environment identifier | `production` |
| `PORT` | API listening port | `5000` |
| `WEB_ORIGIN` | Allowed CORS origin (exact frontend URL) | `https://orbital.yourdomain.com` |
| `MONGODB_URI` | MongoDB connection URI with auth & replica set | `mongodb+srv://orbital_user:<SECRET>@cluster0.mongodb.net/orbital?retryWrites=true&w=majority` |
| `SESSION_SECRET` | High-entropy session encryption secret (>= 32 chars) | `openssl rand -hex 32` |
| `SESSION_COOKIE_NAME` | Name for server session cookie | `orbital.sid` |
| `VITE_API_URL` | Base API endpoint for the web client | `https://api.orbital.yourdomain.com/api/v1` |

> **Security Note:** In `production` (`NODE_ENV=production`), session cookies automatically enforce `httpOnly: true`, `secure: true` (HTTPS required), and `sameSite: 'strict'`.

---

## 3. Production Build & Execution

### Option A: Direct Node.js / Process Manager (PM2 / Systemd)

1. **Install Dependencies:**
   ```bash
   npm ci --omit=dev
   ```

2. **Build Production Assets:**
   ```bash
   npm run build
   ```
   Static frontend files will be generated in `apps/web/dist`.

3. **Start the API Server with PM2:**
   ```bash
   pm2 start apps/api/src/server.js --name "orbital-api" -i max
   ```

4. **Serve Static Web Bundle via Nginx:**
   ```nginx
   server {
       listen 443 ssl http2;
       server_name orbital.yourdomain.com;

       root /var/www/orbital/apps/web/dist;
       index index.html;

       location / {
           try_files $uri $uri/ /index.html;
       }

       location /api/ {
           proxy_pass http://127.0.0.1:5000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

---

## 4. Database Indexes & Performance Verification

The following critical compound indexes are automatically verified and managed by Mongoose models on startup:

- **Issues:**
  - `{ teamId: 1, sequence: 1 }` (unique)
  - `{ teamId: 1, identifier: 1 }` (unique)
  - `{ workspaceId: 1, teamId: 1, statusCategory: 1, updatedAt: -1 }`
  - `{ workspaceId: 1, assigneeId: 1, statusCategory: 1 }`
  - `{ workspaceId: 1, projectId: 1 }`
  - `{ workspaceId: 1, priority: 1, updatedAt: -1 }`
- **Projects:**
  - `{ workspaceId: 1, teamId: 1, status: 1, updatedAt: -1 }`
  - `{ workspaceId: 1, ownerId: 1, status: 1 }`
- **Notifications:**
  - `{ recipientId: 1, readAt: 1, createdAt: -1 }`
  - `{ workspaceId: 1, recipientId: 1, createdAt: -1 }`
- **Saved Views:**
  - `{ workspaceId: 1, ownerId: 1, visibility: 1 }`
- **Workspaces & Memberships:**
  - `{ slug: 1 }` (unique)
  - `{ workspaceId: 1, userId: 1 }` (unique)
  - `{ invitationTokenHash: 1 }`

---

## 5. Database Backup and Recovery Procedures

### Automated Backup (`mongodump`)

Run the following cron command daily at 02:00 UTC:

```bash
# Set timestamped archive
BACKUP_DIR="/var/backups/orbital"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
mkdir -p "$BACKUP_DIR"

mongodump \
  --uri="$MONGODB_URI" \
  --gzip \
  --archive="$BACKUP_DIR/orbital_backup_${TIMESTAMP}.gz"

# Retain backups for 30 days
find "$BACKUP_DIR" -type f -name "orbital_backup_*.gz" -mtime +30 -delete
```

### Restoration (`mongorestore`)

To restore from a backup archive:

```bash
mongorestore \
  --uri="$MONGODB_URI" \
  --gzip \
  --archive="/var/backups/orbital/orbital_backup_YYYYMMDD_HHMMSS.gz" \
  --drop
```
*(The `--drop` flag replaces collections in the target database with backup snapshots).*

---

## 6. Health Checks & Monitoring

Orbital provides built-in health probes suitable for load balancers and Kubernetes readiness/liveness checks:

- **Endpoint:** `GET /health` or `GET /api/v1/health`
- **Response Format:**
  ```json
  {
    "status": "ok",
    "service": "orbital-api",
    "version": "1.0.0",
    "timestamp": "2026-10-28T23:00:00.000Z",
    "uptime": 12450,
    "database": {
      "status": "connected"
    }
  }
  ```
- **HTTP Status Codes:**
  - `200 OK`: Database connected, service ready.
  - `503 Service Unavailable`: Database disconnected or in error state.

---

## 7. Rollback Procedures

If an incident or regression occurs during a release deployment:

1. **Fast Static Rollback (Frontend):**
   - Point the reverse proxy (Nginx or CDN) to the previous release folder:
     ```bash
     ln -sfn /var/www/orbital/releases/previous/apps/web/dist /var/www/orbital/current
     nginx -s reload
     ```

2. **API Rollback (Backend):**
   - Revert PM2 or container image to previous release tag:
     ```bash
     pm2 restart orbital-api --update-env
     ```

3. **Database Consistency Rollback:**
   - Orbital changes are backward-compatible schema expansions. If a breaking data change occurs, restore the pre-deployment backup using `mongorestore` as documented in Section 5.
