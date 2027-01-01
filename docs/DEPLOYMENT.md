# Orbital — Production Deployment & Operations Guide

This guide covers Orbital's production architecture, environment variables, database migrations, cloud deployment (**Supabase + Render + Vercel**), mobile releases (**EAS Build + EAS Update**), MCP setup, and post-deploy verification.

---

## 1. Production Architecture Overview

Orbital runs as a modular-monolith monorepo (`apps/*`):

- **Database & Auth (Supabase):** Managed PostgreSQL 15+ (`ap-northeast-1` / pooled connections via Prisma v6) and Supabase Auth (Email/Password + Google & GitHub OAuth).
- **Backend API (`apps/api`):** Node.js 20+ Express REST API (`/api/v1`) on Render. Handles RBAC, workspace isolation, GitHub App webhooks/sync, Expo push notifications, cookie sessions, and MCP SSE endpoints.
- **Web Frontend (`apps/web`):** React 18 + Vite SPA deployed to Vercel. Authenticates via Supabase Auth and calls the API with Bearer JWTs (or cookie session fallback).
- **Mobile App (`apps/mobile`):** Expo SDK 52 (React Native 0.76) app built via EAS Build and updated over the air via EAS Update. Uses `SecureStore` (chunked >1800 chars), React Query + `AsyncStorage` (`1.23.1`) persistence, and `orbital://` OAuth deep links.
- **MCP Server (`apps/mcp`):** Model Context Protocol server (`orbital-mcp`) supporting local `stdio` and hosted HTTP SSE via `orb_` API keys.

```mermaid
flowchart TB
  Supabase["Supabase Cloud (PostgreSQL 15+ & GoTrue Auth)"]
  API["Render — apps/api (Express + Prisma + MCP SSE)"]
  Web["Vercel — apps/web (Vite Static SPA)"]
  Mobile["EAS — apps/mobile (Android APK/AAB, iOS, OTA Updates)"]
  GH["GitHub App & Webhooks"]
  ExpoPush["Expo Push Service"]

  Web -->|"HTTPS / JSON"| API
  Mobile -->|"HTTPS / JSON"| API
  Web -->|"Auth / OAuth"| Supabase
  Mobile -->|"Auth / OAuth (orbital://)"| Supabase
  API -->|"Prisma (owner role, RLS enabled)"| Supabase
  API <-->|"REST & Webhooks"| GH
  API -->|"Push"| ExpoPush
```

---

## 2. Environment Configuration

Use `.env.example` (root) and `apps/mobile/.env.example` as templates. Never commit real `.env` files or secrets.

### Backend API (`apps/api`)

| Variable | Description | Production Example |
| --- | --- | --- |
| `NODE_ENV` | Environment mode | `production` |
| `PORT` | Listening port | `5000` (or host-assigned) |
| `WEB_ORIGIN` | Allowed CORS origin (exact web URL) | `https://<your-app>.vercel.app` |
| `API_PUBLIC_URL` | Public API URL for GitHub callbacks (auto-set on Render if no custom domain) | `https://api.orbital.app` |
| `DATABASE_URL` | Supabase pooled connection string | `postgresql://postgres.xxx:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?connect_timeout=15` |
| `DIRECT_URL` | Supabase direct connection string for migrations | `postgresql://postgres.xxx:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?connect_timeout=15` |
| `SUPABASE_URL` | Supabase project URL | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase **publishable/anon** key | `sb_publishable_...` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-only) | `sb_secret_...` |
| `SESSION_SECRET` | Random secret (>= 32 chars) | `openssl rand -hex 32` |
| `SESSION_COOKIE_NAME` | Session cookie name | `orbital.sid` |
| `COOKIE_SAME_SITE` | Optional cookie policy (`lax` \| `strict` \| `none`) | `none` (cross-origin) |

#### Optional GitHub App Integration (`apps/api`)

| Variable | Description |
| --- | --- |
| `GITHUB_APP_ID` | GitHub App ID |
| `GITHUB_APP_SLUG` | Required when `GITHUB_APP_ID` is set (last segment of `https://github.com/apps/<slug>`) |
| `GITHUB_CLIENT_ID` | GitHub App OAuth client ID |
| `GITHUB_CLIENT_SECRET` | GitHub App OAuth client secret |
| `GITHUB_WEBHOOK_SECRET` | Webhook signature verification secret |
| `GITHUB_PRIVATE_KEY` | App private key PEM |

### Frontend Web (`apps/web`)

| Variable | Description | Production Example |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key | `sb_publishable_...` |
| `VITE_API_URL` | Base API endpoint | `https://<your-api>.onrender.com/api/v1` |

> Never put secrets in `VITE_*` variables — Vite embeds them in the client bundle.

### Mobile App (`apps/mobile`)

Configured in EAS environments (`development`, `preview`, `production`) and locally via `apps/mobile/.env`:

| Variable | Description | Example |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Base API endpoint | `https://<your-api>.onrender.com/api/v1` |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL | `https://<project-ref>.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable/anon key | `sb_publishable_...` |
| `EXPO_PUBLIC_PASSWORD_RESET_URL` | Web password-reset redirect URL | `https://<your-app>.vercel.app/reset-password` |

---

## 3. Database Migrations, RLS & Backups

The schema lives in [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma) and migrations live in [`apps/api/prisma/migrations/`](../apps/api/prisma/migrations/):

- `20261226000000_baseline`
- `20261227000000_review_fixes`
- `20261228000000_invite_links`
- `20261230113000_push_tokens`

### Apply migrations before deploying the API

```bash
npm run db:migrate --workspace=apps/api
```

- Do **not** use `prisma db push` in production — it skips partial unique indexes, enum sort ordering, and RLS statements defined in migrations.
- For an older database created via `db push`, baseline once with `npm run db:baseline --workspace=apps/api` (see [FIX-GUIDE.md](FIX-GUIDE.md#step-6-update-the-live-database)).

### Row-level security (RLS)

Every table has `ROW LEVEL SECURITY` enabled with **no policies**. `apps/api` must connect as the table owner (`postgres` on Supabase). Every new table must include `ALTER TABLE "..." ENABLE ROW LEVEL SECURITY;` in its migration.

### Backups & Restore

- **Automated:** Supabase Dashboard → **Project Settings → Database → Backups** (enable PITR on Pro for second-level recovery).
- **Manual backup / restore:**

```bash
# Backup
pg_dump "$DIRECT_URL" -F c -b -v -f "orbital_backup_$(date +%Y%m%d_%H%M%S).dump"

# Restore
pg_restore -d "$DIRECT_URL" -v --clean --no-owner "orbital_backup_YYYYMMDD_HHMMSS.dump"
```

---

## 4. Cloud Deployment (Supabase + Render + Vercel)

### Step 1: Supabase setup

1. Open your Supabase project dashboard and confirm pooled/direct DB connection strings.
2. Run migrations:
   ```bash
   npm run db:migrate --workspace=apps/api
   ```
3. Under **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-app>.vercel.app`
   - **Redirect URLs:**
     - `https://<your-app>.vercel.app/**`
     - `http://localhost:5173/**` (local web dev)
     - `orbital://**` (mobile OAuth deep-link callback)
4. Under **Authentication → Providers → Email**, keep **Confirm email** enabled (invitations match by email).

### Step 2: Deploy API on Render

1. Create a **Web Service** connected to the `Orbital` repository.
2. Configure:
   - **Region:** closest to your Supabase region (e.g. `Tokyo` for `ap-northeast-1`).
   - **Root Directory:** leave empty (monorepo root).
   - **Runtime:** `Node`
   - **Build Command:**
     ```bash
     npm install && npx prisma generate --schema=apps/api/prisma/schema.prisma
     ```
   - **Start Command:**
     ```bash
     node apps/api/src/server.js
     ```
   - **Health Check Path:** `/health`
3. Add all backend environment variables from Section 2 (plus GitHub App variables if enabled).
4. Record your API URL (e.g. `https://<your-api>.onrender.com`).

### Step 3: Deploy Web on Vercel

1. Import the `Orbital` repository in Vercel.
2. Configure:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `apps/web`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_URL` (`https://<your-api>.onrender.com/api/v1`).
4. Deploy. SPA routing rewrites are configured in [`apps/web/vercel.json`](../apps/web/vercel.json) (and root [`vercel.json`](../vercel.json)).

### Step 4: Finalize CORS & GitHub App callback

1. On Render, confirm `WEB_ORIGIN` matches your exact Vercel URL (`https://<your-app>.vercel.app`).
2. If using the GitHub App:
   - Permissions: **Issues** (read/write), organization **Members** (read-only).
   - Events: **Issues**, **Issue comment**, **Repository**.
   - Callback URL: `<API_PUBLIC_URL>/api/v1/integrations/github/callback`.
   - See [GITHUB-CONNECTION-FLOW.md](GITHUB-CONNECTION-FLOW.md) for verification details.

---

## 5. Mobile Deployment (`apps/mobile` via EAS)

`apps/mobile` uses EAS Build (`apps/mobile/eas.json`) and EAS Update (`runtimeVersion: "1.0.0"` literal in [`apps/mobile/app.json`](../apps/mobile/app.json)).

> **Monorepo requirement:** Always set `NODE_PATH` to `apps/mobile/node_modules` when running `eas update` locally (EAS Build already sets this in `eas.json`).

### Pre-flight check

```bash
npm run lint --workspace=apps/mobile
npm test -w apps/mobile
npm run build -w apps/mobile
```

### Build a new APK / AAB (required for native module changes)

Any change that adds or updates a native package (e.g. `@react-native-async-storage/async-storage`, `expo-font`, `expo-notifications`, `expo-web-browser`) requires a fresh native build:

```powershell
# Android preview APK (internal testing)
Set-Location "d:\Orbital\apps\mobile"
$env:NODE_PATH = "D:\Orbital\apps\mobile\node_modules"
eas build --profile preview --platform android

# Android production AAB (Google Play, autoIncrement: true)
eas build --profile production --platform android
```

> iOS Ad Hoc / TestFlight builds (`eas build --profile preview|production --platform ios`) require an Apple Developer account (`$99/year`).

### Push a JS-only OTA update (no APK rebuild needed)

```powershell
Set-Location "d:\Orbital\apps\mobile"
$env:NODE_PATH = "D:\Orbital\apps\mobile\node_modules"
eas update --channel preview --platform android --message "Describe your change"
```

Users can pull and apply the latest compatible update from **Settings → Check for updates**.

> Do **not** push an OTA update that imports a new native module to older APKs — bump `runtimeVersion` in `app.json` and distribute a new native build first.

---

## 6. Health Checks & Monitoring

- **Endpoint:** `GET /health` or `GET /api/v1/health`
- **200 OK:** `{ "status": "ok", "database": { "status": "connected" }, ... }`
- **503 Service Unavailable:** PostgreSQL unreachable or disconnected.

---

## 7. Connecting Model Context Protocol (MCP)

1. In Orbital (**Settings → API keys**), generate a key (`orb_...`).
2. **Local `stdio` (Cursor / Claude Desktop):**
   ```json
   {
     "mcpServers": {
       "orbital": {
         "command": "node",
         "args": ["<PATH_TO_ORBITAL>/apps/mcp/bin/orbital-mcp.js"],
         "env": {
           "ORBITAL_API_KEY": "orb_your_generated_token_here",
           "ORBITAL_API_URL": "https://<your-api>.onrender.com/api/v1"
         }
       }
     }
   }
   ```
3. **Hosted HTTP SSE:**
   - Stream: `https://<your-api>.onrender.com/api/v1/mcp/sse`
   - Messages: `https://<your-api>.onrender.com/api/v1/mcp/messages`
   - Auth header: `Authorization: Bearer orb_your_generated_token_here`

---

## 8. Post-Deploy Smoke Test Checklist

1. **API health:** `curl -s https://<your-api>.onrender.com/health` returns `status: "ok"` and `database.status: "connected"`.
2. **Web auth & SPA routing:** Load `https://<your-app>.vercel.app`, sign in, navigate to `/<workspace>/issues` and refresh (no 404).
3. **Web caching:** Switch between **All Issues** and **My Issues** and confirm no stale rows flash from the previous scope.
4. **Core writes:** Create a workspace/issue, move status, add comment/label, and confirm persistence across refresh.
5. **Mobile:** Install latest APK, verify Google/GitHub OAuth returns via `orbital://login`, verify offline/cold-launch cached data, test theme persistence across logout, and check **Settings → Check for updates**.
