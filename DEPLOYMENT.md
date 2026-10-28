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

| Variable              | Description                                          | Production Example                                                                             |
| :-------------------- | :--------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `NODE_ENV`            | Environment identifier                               | `production`                                                                                   |
| `PORT`                | API listening port                                   | `5000`                                                                                         |
| `WEB_ORIGIN`          | Allowed CORS origin (exact frontend URL)             | `https://orbital.yourdomain.com`                                                               |
| `MONGODB_URI`         | MongoDB connection URI with auth & replica set       | `mongodb+srv://orbital_user:<SECRET>@cluster0.mongodb.net/orbital?retryWrites=true&w=majority` |
| `SESSION_SECRET`      | High-entropy session encryption secret (>= 32 chars) | `openssl rand -hex 32`                                                                         |
| `SESSION_COOKIE_NAME` | Name for server session cookie                       | `orbital.sid`                                                                                  |
| `VITE_API_URL`        | Base API endpoint for the web client                 | `https://api.orbital.yourdomain.com/api/v1`                                                    |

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

_(The `--drop` flag replaces collections in the target database with backup snapshots)._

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

---

## 8. Cloud Deployment Guide: MongoDB Atlas + Render + Vercel

This section provides a step-by-step walkthrough to deploy Orbital using free/scalable cloud services:

- **Database**: MongoDB Atlas (Managed Cloud Replica Set)
- **Backend API**: Render (Node.js Web Service)
- **Frontend Web**: Vercel (Global Edge Network)

```
┌─────────────────────────────────┐
│     Vercel (React Frontend)     │
│  https://orbital-app.vercel.app │
└────────────────┬────────────────┘
                 │ HTTPS (with credentials)
┌────────────────▼────────────────┐
│      Render (Express API)       │
│ https://orbital-api.onrender.com│
└────────────────┬────────────────┘
                 │ MONGODB_URI (TLS)
┌────────────────▼────────────────┐
│      MongoDB Atlas Cluster      │
│   cluster0.mongodb.net/orbital  │
└─────────────────────────────────┘
```

---

### Step 1: Set Up MongoDB Atlas

1. **Create an Atlas Account & Cluster:**
   - Sign up at [mongodb.com/atlas](https://www.mongodb.com/atlas).
   - Create a new project named `Orbital`.
   - Create a free **M0 Sandbox** cluster (choose AWS/GCP and your nearest region).

2. **Configure Database User:**
   - Go to **Security > Database Access > Add New Database User**.
   - Authentication Method: **Password**.
   - Username: `orbital_admin`.
   - Generate or set a strong password (save this).
   - Built-in Role: **Read and write to any database**.

3. **Configure Network Access:**
   - Go to **Security > Network Access > Add IP Address**.
   - Select **Allow Access From Anywhere** (`0.0.0.0/0`) since Render uses dynamic outbound IP addresses.
   - Click **Confirm**.

4. **Obtain Connection String:**
   - Go to **Database > Clusters > Connect > Drivers (Node.js)**.
   - Copy the SRV URI:
     ```
     mongodb+srv://orbital_admin:<PASSWORD>@cluster0.xxxxx.mongodb.net/orbital?retryWrites=true&w=majority
     ```
   - Replace `<PASSWORD>` with your database user password, and set the database name to `/orbital`.

---

### Step 2: Deploy Backend API on Render

1. **Create Render Web Service:**
   - Sign up at [render.com](https://render.com) and link your GitHub repository.
   - Click **New + > Web Service**.
   - Select your `Orbital` repository.

2. **Configure Service Settings:**
   - **Name**: `orbital-api`
   - **Region**: Same geographical region as your MongoDB Atlas cluster.
   - **Branch**: `main`
   - **Root Directory**: Leave blank (monorepo root) or set to `apps/api`.
   - **Runtime**: `Node`
   - **Build Command**:
     ```bash
     npm install --workspace=apps/api
     ```
   - **Start Command**:
     ```bash
     npm run start -w apps/api
     ```
   - **Instance Type**: Free

3. **Configure Environment Variables on Render:**
   In the **Environment** tab, add the following key-value pairs:

   | Key                   | Value                                                                                          | Notes                                                                                     |
   | :-------------------- | :--------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
   | `NODE_ENV`            | `production`                                                                                   | Enables secure cookies and production middleware                                          |
   | `PORT`                | `10000`                                                                                        | Render default port (or any port; Render binds automatically)                             |
   | `MONGODB_URI`         | `mongodb+srv://orbital_admin:...@cluster0.xxx.mongodb.net/orbital?retryWrites=true&w=majority` | From Step 1                                                                               |
   | `SESSION_SECRET`      | _(64-character random string)_                                                                 | Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `SESSION_COOKIE_NAME` | `orbital.sid`                                                                                  | Session cookie identifier                                                                 |
   | `WEB_ORIGIN`          | `https://your-orbital-app.vercel.app`                                                          | **Set this after Step 3** once Vercel gives you your frontend URL                         |
   | `COOKIE_SAME_SITE`    | `none`                                                                                         | Required for cross-domain cookies between Vercel and Render                               |

4. **Health Check Path:**
   - Under **Advanced Settings**, set **Health Check Path** to `/health`.
   - Click **Create Web Service**.
   - Render will build and deploy your API. Once finished, copy your Render service URL (e.g. `https://orbital-api.onrender.com`).
   - Test it in your browser: `https://orbital-api.onrender.com/health` should return `{"status":"ok"}`.

---

### Step 3: Deploy Frontend on Vercel

1. **Import Repository in Vercel:**
   - Sign up at [vercel.com](https://vercel.com) and click **Add New... > Project**.
   - Import your `Orbital` repository.

2. **Configure Project Settings:**
   - **Framework Preset**: `Vite`
   - **Root Directory**: Click `Edit` and select `apps/web`.
   - **Build Command**: `npm run build` (or leave default Vite command).
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`

3. **Configure Environment Variables on Vercel:**
   Add the following environment variable:

   | Key            | Value                                     | Notes                           |
   | :------------- | :---------------------------------------- | :------------------------------ |
   | `VITE_API_URL` | `https://orbital-api.onrender.com/api/v1` | Your Render API URL from Step 2 |

4. **Add SPA Routing Configuration (`apps/web/vercel.json`):**
   To support client-side routing and prevent 404s on page refresh:

   ```json
   {
     "rewrites": [
       {
         "source": "/(.*)",
         "destination": "/index.html"
       }
     ]
   }
   ```

5. **Deploy:**
   - Click **Deploy**. Vercel will compile the React app and deploy to global edge CDN in ~1 minute.
   - Note down your live Vercel URL (e.g. `https://orbital-web-xxx.vercel.app`).

---

### Step 4: Link Frontend and Backend (Final Step)

1. Return to **Render > orbital-api > Environment**.
2. Update `WEB_ORIGIN` to your exact Vercel deployment URL:
   ```env
   WEB_ORIGIN=https://your-orbital-app.vercel.app
   ```
3. Save changes. Render will automatically redeploy with the updated CORS allowlist.

---

### Step 5: Verification & Smoke Test

Once both are deployed, run this quick smoke test checklist on your live site:

1. Open your Vercel URL (`https://your-orbital-app.vercel.app`).
2. Register a new user account.
3. Verify that the session cookie (`orbital.sid`) is stored in Developer Tools (`Application > Cookies`).
4. Create a workspace, team, and an issue.
5. Switch between Board and List views.
6. Verify live health check:
   ```bash
   curl -I https://orbital-api.onrender.com/health
   # Expected: HTTP/2 200 OK
   ```

---

## 8. Connecting Model Context Protocol (MCP) to Your Deployed Instance

**You do NOT need to deploy a separate server or extra service for MCP.**

### A. Desktop AI Assistants (Claude Desktop, Cursor IDE, Antigravity)

Desktop AI tools run the MCP server as a **local process** on your workstation via standard input/output (`stdio`). It communicates over HTTPS directly with your deployed Render backend:

1. In your deployed Orbital web app, go to **Settings > API Keys & MCP**.
2. Click **Create new key** and copy your `orb_...` token.
3. Configure your desktop AI tool:

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "orbital": {
      "command": "node",
      "args": ["<PATH_TO_ORBITAL>/apps/mcp/bin/orbital-mcp.js"],
      "env": {
        "ORBITAL_API_KEY": "orb_your_generated_token_here",
        "ORBITAL_API_URL": "https://your-orbital-api.onrender.com/api/v1"
      }
    }
  }
}
```

**Cursor IDE** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "orbital": {
      "command": "node",
      "args": ["<PATH_TO_ORBITAL>/apps/mcp/bin/orbital-mcp.js"],
      "env": {
        "ORBITAL_API_KEY": "orb_your_generated_token_here",
        "ORBITAL_API_URL": "https://your-orbital-api.onrender.com/api/v1"
      }
    }
  }
}
```

### B. Remote Cloud Agents (Web & Hosted AI)

The MCP Server-Sent Events (SSE) endpoint is **already baked directly into your Express backend (`apps/api`)**:

- **SSE Stream URL**: `https://your-orbital-api.onrender.com/api/v1/mcp/sse`
- **Messages URL**: `https://your-orbital-api.onrender.com/api/v1/mcp/messages`
- **Authentication**: `Authorization: Bearer orb_your_generated_token_here`

Any remote cloud AI agent connecting to this endpoint works automatically without requiring any extra hosting or configuration!
