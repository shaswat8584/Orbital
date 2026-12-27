# Orbital Production Deployment & Operations Guide

This document details the production architecture, environment configuration, database management, cloud deployment (Supabase + Render + Vercel), and rollback procedures for the Orbital project management platform.

---

## 1. Production Architecture Overview

  Orbital is architected as a modern cloud-native monorepo:

- **Frontend (`apps/web`)**: React SPA built with Vite and Tailwind CSS. Authenticates via Supabase Auth and consumes the Express API with bearer JWT tokens. Compiled into static assets deployed to an edge CDN (Vercel, Cloudflare Pages, Netlify, or AWS S3/CloudFront).
- **Backend API (`apps/api`)**: Node.js 20+ Express REST API running Prisma ORM v6. Handles business logic, rate limiting, and dual authentication (Supabase JWTs for users, high-entropy `orb_` Bearer tokens for API keys and MCP).
- **Database & Auth (Supabase)**: Managed PostgreSQL 15+ hosted on Supabase (AWS Tokyo `ap-northeast-1`) utilizing transaction/session connection pooling (`aws-0-ap-northeast-1.pooler.supabase.com:5432`), automated backups, and built-in OAuth / Email authentication.
- **AI Agent Protocol (`apps/mcp`)**: Integrated Model Context Protocol (MCP) server supporting local `stdio` processes for desktop AI assistants and HTTP Server-Sent Events (SSE) endpoints directly on the Express API for cloud AI agents.

```
┌─────────────────────────────────┐
│     Supabase Cloud              │ ◄── Managed Database & Auth
│  - PostgreSQL 15+ (Prisma)      │     (AWS Tokyo ap-northeast-1)
│  - Supabase Auth (GoTrue)       │
└──────────────┬──────────────────┘
               │
       ┌───────┴───────────────────────┐
       ▼                               ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐
│  Render / Railway (API)     │ │   Vercel (React Frontend)   │
│  - Node.js Express          │ │   - Vite Static Build       │
│  - Prisma ORM v6 Client     │ │   - Supabase Auth JS Client │
│  - MCP SSE Server           │ │   - SPA Client Routing      │
│  https://api.orbital.app    │ │   https://orbital.app       │
└─────────────────────────────┘ └─────────────────────────────┘
```

---

## 2. Environment Configuration

All production deployments require the following environment variables:

### Backend API (`apps/api`)

| Variable                    | Description                                          | Production Example                                                                                               |
| :-------------------------- | :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                  | Environment identifier                               | `production`                                                                                                     |
| `PORT`                      | API listening port                                   | `5000` (or dynamic port assigned by host)                                                                        |
| `WEB_ORIGIN`                | Allowed CORS origin (exact frontend URL)             | `https://orbital-web.vercel.app`                                                                                 |
| `DATABASE_URL`              | Supabase pooled connection string (port 5432/6543)   | `postgresql://postgres.xxx:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?connect_timeout=15` |
| `DIRECT_URL`                | Supabase direct connection string for migrations     | `postgresql://postgres.xxx:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?connect_timeout=15` |
| `SUPABASE_URL`              | Supabase project API URL                             | `https://vwlkirdlezhanvvlwisq.supabase.co`                                                                       |
| `SUPABASE_ANON_KEY`         | Public anonymous API key                             | `sb_secret_...`                                                                                                  |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key for backend admin operations        | `sb_secret_...`                                                                                                  |
| `SESSION_SECRET`            | High-entropy cryptographic secret (>= 32 chars)      | `openssl rand -hex 32`                                                                                           |
| `SESSION_COOKIE_NAME`       | Cookie name for session fallback                     | `orbital.sid`                                                                                                    |

### Frontend Web (`apps/web`)

| Variable                 | Description                               | Production Example                         |
| :----------------------- | :---------------------------------------- | :----------------------------------------- |
| `VITE_SUPABASE_URL`      | Supabase project API URL                  | `https://vwlkirdlezhanvvlwisq.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable anonymous key        | `sb_publishable_...`                       |
| `VITE_API_URL`           | Full base API endpoint for the web client | `https://orbital-api.onrender.com/api/v1`  |

---


## 3. Database Schema, Migrations & Maintenance

The PostgreSQL schema is defined declaratively in [`apps/api/prisma/schema.prisma`](./apps/api/prisma/schema.prisma).


### Schema Synchronization


To sync the schema with the live Supabase PostgreSQL database:

```bash
# Generate the Prisma Client
npx prisma generate --schema=apps/api/prisma/schema.prisma

# Push schema changes directly to Supabase
npx prisma db push --schema=apps/api/prisma/schema.prisma
npx prisma db execute --schema=apps/api/prisma/schema.prisma --file=apps/api/prisma/sql/pending-invitations.sql
```

Run both steps before deploying the API. The schema adds GitHub comment receipts.
The SQL script enforces one pending invitation per workspace and normalized email.
It retains the latest-expiring pending link and marks older duplicates declined.
Review duplicate invitations before rollout. The script is safe to rerun.

### GitHub connection ownership

For an existing database, apply [the ownership migration](apps/api/prisma/sql/github-connection-ownership.sql) before deploying the new API. The migration adds the same column and index as the updated Prisma schema. Regenerate the Prisma client and release the API and web app together.

Each admin must select **Connect GitHub** and verify their own installations once. Legacy rows remain hidden until verified. Existing mappings, policies and linked issues are retained. See the [connection flow](GITHUB-CONNECTION-FLOW.md) for details.

### Relational Integrity & Cascades

- Foreign key relations utilize `onDelete: Cascade` to ensure complete cleanup (e.g., deleting a Workspace automatically cascades to Teams, Memberships, Issues, Labels, Views, and API Keys).
- Project deletions safely set `projectId = NULL` on linked issues (`onDelete: SetNull`).


### Supabase Automated Backups & PITR

Supabase automatically takes daily backups of the database:

- **Daily Backups:** Available in **Supabase Dashboard > Settings > Database > Backups**.
- **Point-in-Time Recovery (PITR):** Can be enabled in Supabase Pro for continuous rollbacks to any second within the retention window.

### Manual Backup (`pg_dump`)

```bash
# Backup database snapshot
pg_dump "$DIRECT_URL" -F c -b -v -f "orbital_backup_$(date +%Y%m%d_%H%M%S).dump"
```



### Manual Restoration (`pg_restore`)

```bash
# Restore database snapshot
pg_restore -d "$DIRECT_URL" -v --clean --no-owner "orbital_backup_YYYYMMDD_HHMMSS.dump"
```

---


## 4. Step-by-Step Cloud Deployment (Vercel + Render + Supabase)

This setup uses zero-cost / low-cost production hosting with continuous delivery from GitHub:

- **Database & Auth:** Supabase (Cloud PostgreSQL & GoTrue)
- **Backend API:** Render (Node.js Web Service)
- **Frontend Web:** Vercel (Edge CDN Static Hosting)

---


### Step 1: Verify Supabase Settings


1. Open the [Supabase Dashboard](https://supabase.com/dashboard/project/vwlkirdlezhanvvlwisq).
2. Go to **Project Settings > Database**:
   - Confirm your **Connection string** (URI mode, Port `5432` with connection pooling).
3. Ensure schema is in sync:
   ```bash
   npx prisma db push --schema=apps/api/prisma/schema.prisma
   npx prisma db execute --schema=apps/api/prisma/schema.prisma --file=apps/api/prisma/sql/pending-invitations.sql
   ```

---

### Step 2: Deploy Backend API on Render

3. Sign up or log in at [render.com](https://render.com).
4. Click **New +** &rarr; **Web Service**.
5. Connect your GitHub repository (`Orbital`).
6. Configure the service settings:
   - **Name:** `orbital-api`
   - **Region:** `Tokyo (Japan)` or closest to your Supabase region (`ap-northeast-1`).
   - **Branch:** `main` (or your active release branch).
   - **Root Directory:** Leave empty (uses workspace root).
   - **Runtime:** `Node`
   - **Build Command:**
     ```bash
     npm install && npx prisma generate --schema=apps/api/prisma/schema.prisma
     ```
   - **Start Command:**
     ```bash
     node apps/api/src/server.js
     ```
   - **Instance Type:** `Free` or `Starter`
7. Under **Environment Variables**, add:
   - `NODE_ENV`: `production`
   - `PORT`: `5000`
   - `DATABASE_URL`: _(your Supabase pooled connection string)_
   - `DIRECT_URL`: _(your Supabase direct connection string)_
   - `SUPABASE_URL`: `https://vwlkirdlezhanvvlwisq.supabase.co`
   - `SUPABASE_ANON_KEY`: _(your Supabase anon key)_
   - `SUPABASE_SERVICE_ROLE_KEY`: _(your Supabase service role key)_
   - `SESSION_SECRET`: _(32+ random characters)_
   - `WEB_ORIGIN`: `https://orbital-web.vercel.app` _(update with your Vercel URL after Step 3)_
8. In **Advanced Settings**, set **Health Check Path** to:
   ```text
   /health
   ```
9. Click **Create Web Service**.
10. Note your public backend URL once deployed:
    `https://orbital-api-xxxx.onrender.com`

---

### Step 3: Deploy Frontend on Vercel

1. Log in to [vercel.com](https://vercel.com) and click **Add New** &rarr; **Project**.
1. Select your `Orbital` GitHub repository.
1. Configure the build settings:
   - **Framework Preset:** `Vite`
   - **Root Directory:** Click _Edit_ and select **`apps/web`**
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
1. Under **Environment Variables**, add:

     | Variable | Value |
     | :--- | :--- |
     | `VITE_SUPABASE_URL` | `https://vwlkirdlezhanvvlwisq.supabase.co` |
     | `VITE_SUPABASE_ANON_KEY` | _(your publishable anon key)_ |
     | `VITE_API_URL` | `https://orbital-api-xxxx.onrender.com/api/v1` _(Render API URL from Step 2)_ |

1. Click **Deploy**.

   > **Note on Client-Side Routing:** The repository includes [`apps/web/vercel.json`](./apps/web/vercel.json) and [`apps/web/public/_redirects`](./apps/web/public/_redirects), routing all incoming paths (`/issues`, `/teams`, `/settings`) to `index.html` so React Router avoids 404s on browser refresh.

---

   ```

### Step 4: Configure Supabase Auth Redirect URLs

1. Return to the [Supabase Dashboard](https://supabase.com/dashboard/project/vwlkirdlezhanvvlwisq).
2. Navigate to **Authentication** &rarr; **URL Configuration**.
3. Set **Site URL** to:
   ```text
   https://<your-vercel-domain>.vercel.app
   ```
4. In **Redirect URLs**, add:
   ```text
   https://<your-vercel-domain>.vercel.app/**
   ```
5. Go to the **Email** sign-in provider and turn on **Confirm email**. Invitations are matched by email address, so an unconfirmed address must never be able to sign in.
6. Click **Save**. This ensures magic links, email confirmations, and OAuth providers (GitHub/Google) redirect back to your live frontend.

---


### Step 5: Update CORS Origin on Render

3. Go to your Render dashboard for `orbital-api`.
4. In the **Environment** tab, set `WEB_ORIGIN` to your exact Vercel frontend URL:
   ```env
   WEB_ORIGIN=https://<your-vercel-domain>.vercel.app
   ```
5. Save changes. Render will automatically redeploy with the updated CORS allowlist.

---


## 5. Health Checks & Monitoring

   Orbital provides built-in health probes suitable for uptime monitors, load balancers, and container orchestration:

- **Endpoint:** `GET /health` or `GET /api/v1/health`
- **Response Format:**
  ```json
  {
    "status": "ok",
    "service": "orbital-api",
    "version": "1.0.0",
    "timestamp": "2026-10-29T16:12:10.867Z",
    "uptime": 12450,
    "database": {
      "status": "connected"
    }
  }
  ```
- **HTTP Status Codes:**
  - `200 OK`: PostgreSQL connected via Prisma, API operational.
  - `503 Service Unavailable`: PostgreSQL connection dropped or unreachable.

---

## 6. Connecting Model Context Protocol (MCP)

Orbital includes a full Model Context Protocol implementation for AI agents.

### A. Desktop AI Assistants (Cursor IDE, Claude Desktop, Antigravity)

Desktop AI tools run the MCP server as a **local process** via `stdio` communicating over HTTPS with your live deployed backend:

1. In your deployed Orbital web app, go to **Settings > API Keys & MCP**.
2. Click **Create new key** and copy your `orb_...` token.
4. Configure your assistant:

**Cursor IDE** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "orbital": {
      "command": "node",
      "args": ["<PATH_TO_ORBITAL>/apps/mcp/bin/orbital-mcp.js"],
      "env": {
        "ORBITAL_API_KEY": "orb_your_generated_token_here",
        "ORBITAL_API_URL": "https://orbital-api-xxxx.onrender.com/api/v1"
      }
    }
  }
}
```

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "orbital": {
      "command": "node",
      "args": ["<PATH_TO_ORBITAL>/apps/mcp/bin/orbital-mcp.js"],
      "env": {
        "ORBITAL_API_KEY": "orb_your_generated_token_here",
        "ORBITAL_API_URL": "https://orbital-api-xxxx.onrender.com/api/v1"
      }
    }
  }
}
```

### B. Hosted AI Agents (Server-Sent Events)

For remote agent frameworks, the Express API natively serves MCP over HTTP SSE:

- **SSE Stream URL:** `https://orbital-api-xxxx.onrender.com/api/v1/mcp/sse`
- **Messages Endpoint:** `https://orbital-api-xxxx.onrender.com/api/v1/mcp/messages`
- **Authentication:** `Authorization: Bearer orb_your_generated_token_here`

---

## 7. Production Verification & Smoke Test Checklist

Once deployed, verify the live deployment with this checklist:

1. **Health Probe:**
   ```bash
   curl -s https://orbital-api-xxxx.onrender.com/health | jq .
   # Expected: {"status":"ok","database":{"status":"connected"}}
   ```
2. **Frontend Load:** Open `https://<your-app>.vercel.app` in an incognito window.
3. **Authentication:**
   - Register a new account or log in with Supabase Auth.
   - Verify that the Supabase access token is received and attached to subsequent API calls.
4. **Data Operations:**
   - Create a workspace and verify that a default team is automatically provisioned.
   - Create an issue, assign a priority, and move it across columns.
   - Add a comment and a label to verify relational writes in PostgreSQL.
5. **SPA Refresh:**
   - Navigate directly to `https://<your-app>.vercel.app/issues` and refresh the page to confirm that the rewrite rule resolves without 404s.
