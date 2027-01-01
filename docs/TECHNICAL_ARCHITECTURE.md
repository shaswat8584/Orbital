# Orbital — Technical Architecture

**Version:** 2.1 (detailed, code-verified)  
**Architecture style:** Modular monolith (npm workspaces monorepo)  
**Language:** JavaScript + JSX only (no TypeScript)  
**Related docs:** [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) · [DEPLOYMENT.md](./DEPLOYMENT.md) · [GITHUB-CONNECTION-FLOW.md](./GITHUB-CONNECTION-FLOW.md) · [AGENTS.md](../AGENTS.md)

---

## 1. System Overview

Orbital is a multi-tenant issue-tracking and project-execution platform organized as four npm-workspace apps:

- **`apps/api`** — Express REST API (`/api/v1`), authorization/RBAC, Prisma ORM, PostgreSQL session store, GitHub App two-way sync & webhooks, Expo push delivery, and integrated MCP SSE endpoint.
- **`apps/web`** — React 18 + Vite SPA with Tailwind CSS, 12 themes (`globals.css` + `themes.css`), TipTap rich/markdown editor, `@dnd-kit` Kanban/list, and bounded in-memory SWR issue caching.
- **`apps/mobile`** — Expo SDK 52 (React Native 0.76.9) app with Expo Router 4, 12 themes, custom animated splash & SVG notch tab bar, chunked `SecureStore` auth, `@tanstack/react-query` + `AsyncStorage` persistent caching, push notifications, and EAS Updates.
- **`apps/mcp`** — Standalone `@orbital/mcp` server (`bin/orbital-mcp.js`) exposing 19 tools and 3 prompts over `stdio` or loopback SSE using `orb_` API keys.

```mermaid
flowchart TB
  Web["apps/web (React 18 + Vite + Tailwind + SWR)"]
  Mobile["apps/mobile (Expo SDK 52 + React Query + AsyncStorage)"]
  MCP["apps/mcp (CLI stdio / loopback SSE)"]
  API["apps/api (Express /api/v1 + Prisma + Zod)"]
  SupaAuth["Supabase Auth (Email + Google/GitHub OAuth)"]
  DB["PostgreSQL on Supabase (RLS enabled, no policies)"]
  GH["GitHub App & Webhooks"]
  ExpoPush["Expo Push Service"]

  Web -->|"HTTPS / JSON (Bearer JWT or Cookie)"| API
  Mobile -->|"HTTPS / JSON (Bearer JWT)"| API
  MCP -->|"HTTPS / JSON (Bearer orb_ key)"| API
  Web -->|"Auth / OAuth"| SupaAuth
  Mobile -->|"Auth / OAuth (orbital://login)"| SupaAuth
  API -->|"Prisma (table owner)"| DB
  API <-->|"REST & HMAC Webhooks"| GH
  API -->|"Batched Push + Receipts"| ExpoPush
```

**Hard boundary:** Clients never connect directly to PostgreSQL. Row-level security (RLS) is enabled with **no policies** on every table (`20261227000000_review_fixes`); only `apps/api` reads and writes as the table owner.

---

## 2. Monorepo Layout

```text
Orbital/
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── migrations/         # baseline, review_fixes, invite_links, push_tokens
│   │   └── src/
│   │       ├── app.js              # Express middleware stack & /api/v1 mounts
│   │       ├── server.js
│   │       ├── config/env.js       # Zod env validation
│   │       ├── middleware/         # auth, errorHandler, rate limiters
│   │       ├── access/teamAccess.js
│   │       └── modules/            # activities, apiKeys, auth, comments, integrations,
│   │                               # issues, labels, mcp, memberships, notifications,
│   │                               # projects, search, teams, users, views, workspaces
│   ├── web/
│   │   ├── vite.config.js
│   │   ├── vercel.json
│   │   └── src/
│   │       ├── main.jsx
│   │       ├── app/App.jsx
│   │       ├── components/         # layout/AppShell, common/RichDocumentEditor, common/ThemeDecor, kibo-ui/
│   │       ├── features/           # auth, comments, issues, labels, notifications, profile,
│   │       │                       # projects, search, settings, teams, workspace
│   │       ├── lib/                # apiClient, supabaseClient, access, inviteUtils, utils, themes
│   │       ├── styles/             # globals.css, themes.css
│   │       └── test/setup.js
│   ├── mobile/
│   │   ├── app.json
│   │   ├── eas.json
│   │   ├── src/
│   │   │   ├── app/                # _layout, login, register, overview, (tabs)/, issues/, projects/,
│   │   │   │                       # teams/, workspaces/, labels/, integrations/
│   │   │   ├── components/         # NotchTabBar, RetroDots, ThemedSplash, IssuesBoard, IssueRow,
│   │   │   │                       # EmptyState, PickerSheet, PixelSprite
│   │   │   ├── context/            # AuthContext, WorkspaceContext
│   │   │   └── lib/                # apiClient, queryClient, supabase, theme, themeMode, issues,
│   │   │                           # markdownChecklist, notifications, pushNotifications, authSequence, workspaceSequence
│   │   └── test/                   # 7 node --test files (50 tests)
│   └── mcp/
│       ├── bin/orbital-mcp.js
│       ├── src/                    # client.js, tools.js, server
│       └── tests/
├── docs/
├── AGENTS.md
└── package.json
```

---

## 3. Backend Architecture (`apps/api`)

### 3.1 Express Middleware Stack Order (`src/app.js`)

1. `trust proxy = 1` (when `NODE_ENV === 'production'`).
2. `helmet({ contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false })`.
3. `cors`: exact `origin: env.WEB_ORIGIN`, `credentials: true`, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, allowed headers `Content-Type, Authorization, X-Requested-With, X-Workspace-Id, X-Github-Browser-Key, X-Github-Picker`.
4. `express.json({ limit: '1mb', verify })` — captures `req.rawBody` for GitHub HMAC webhook verification.
5. `express.urlencoded({ extended: true, limit: '1mb' })`.
6. `cookieParser()`.
7. `express-session`: `PrismaSessionStore` backed by the `sessions` table (hourly expired-row cleanup via unref'd `setInterval`, no `touch()`), cookie `orbital.sid` (`httpOnly: true`, `secure` in production, `sameSite: env.COOKIE_SAME_SITE || (prod ? 'none' : 'lax')`, `maxAge: 7d`), `resave: false`, `saveUninitialized: false`.
8. **CSRF Origin check:** For non-`GET`/`HEAD`/`OPTIONS` requests that send an `Origin` header **without** an `Authorization` header, requires `origin === new URL(env.WEB_ORIGIN).origin`, else `403 ORIGIN_NOT_ALLOWED`.
9. `morgan('dev')` (disabled when `NODE_ENV === 'test'`).
10. Health routes: `GET /health` and `GET /api/v1/health` (`200` when DB connected or `test`, else `503`).
11. `v1Router` mounted at `/api/v1`.
12. `notFoundHandler` (`404 NOT_FOUND`) → `errorHandler` (maps `ZodError` → `400`, `PrismaClientValidationError` → `400`, `P2034` → `409 WRITE_CONFLICT`, `P2002` → `409 CONFLICT`, `P2023` → `400`, `P2025` → `404`; hides 500 messages in production; includes stack only in dev).

### 3.2 Route-Level Rate Limiters (`express-rate-limit`, `windowMs: 15m`, `standardHeaders: true`)

All limits are raised to `1000` in `test`:

| Limiter               | Max   | Applied to                                | Key                                        |
| --------------------- | ----- | ----------------------------------------- | ------------------------------------------ |
| `authLimiter`         | `20`  | `POST /auth/register`, `POST /auth/login` | IP                                         |
| `sendLimiter`         | `50`  | Invite create/resend/link-reset           | `req.user?.id \|\| ipKeyGenerator(req.ip)` |
| `openLimiter`         | `100` | Invitation preview & accept               | `req.user?.id \|\| ipKeyGenerator(req.ip)` |
| `githubPublicLimiter` | `120` | `GET /integrations/github/callback`       | IP                                         |
| _(none)_              | —     | `POST /integrations/github/webhook`       | Protected by HMAC-SHA256                   |

### 3.3 Authentication & RBAC (`middleware/auth.js`, `access/teamAccess.js`)

`requireAuth` evaluates credentials in strict order with **no fallback** from a supplied Bearer token to a cookie:

1. **`Bearer orb_...` (API key / MCP):** SHA-256 hash lookup in `api_keys`, checks `expiresAt`, best-effort updates `lastUsedAt`, attaches `req.user` and `req.apiKey` (`401 INVALID_API_KEY` on miss).
2. **Other `Bearer <jwt>` (Supabase Auth):** `supabaseAdmin.auth.getUser(rawKey)`. Auto-provisions a `users` row on first login (handling `P2002` race). Returns `503 AUTH_SERVICE_UNAVAILABLE` if Supabase admin is unavailable or returns `>= 500`, else `401 UNAUTHORIZED`.
3. **Cookie session (`req.session.userId`):** Loads user from Prisma; destroys session and returns `401` if user is missing.

RBAC single source of truth (`teamAccess.js`):

- Workspace `owner`/`admin` can view/manage all teams; `member` sees only joined teams (`teamId: null` records are workspace-wide).
- Guards: `requireWorkspaceMember` (alias `requireWorkspaceAccess`), `requireWorkspaceRole(['owner', 'admin'])`, `requireTeamAccess`, `requireTeamLead` (workspace `owner`/`admin` or team `lead`/`admin`), `requireIssueAccess` (UUID or `^[A-Z][A-Z0-9]{1,5}-\d+$`, scoped by param/query/`X-Workspace-Id` or user's workspaces; returns `409 AMBIGUOUS_IDENTIFIER` if multiple accessible workspaces match), plus `requireProjectAccess`, `requireLabelAccess`, `requireCommentAccess`, `requireViewAccess`.

### 3.4 Complete API v1 Endpoint Table (base `/api/v1`)

| Domain                   | Endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Auth / Guards                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| **Health / Root**        | `GET /health`, `GET /api/v1/health`, `GET /api/v1/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Public                              |
| **Auth**                 | `POST /auth/register`, `POST /auth/login` (`authLimiter`), `POST /auth/logout` (no `requireAuth`), `GET /auth/me`, `PATCH /auth/me`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Mixed                               |
| **API Keys**             | `GET /api-keys`, `POST /api-keys`, `DELETE /api-keys/:id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `requireAuth`                       |
| **Workspaces**           | `GET /workspaces`, `POST /workspaces`, `GET /workspaces/:workspaceId`, `PATCH /workspaces/:workspaceId` (admin), `DELETE /workspaces/:workspaceId` (owner)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Member / Admin / Owner              |
| **Members & Invites**    | `GET /workspaces/:workspaceId/members`, `PATCH\|DELETE /workspaces/:workspaceId/members/:membershipId` (admin), `GET /workspaces/invitations/my-pending`, `POST /workspaces/invitations/{my-pending,pending}/:membershipId/{accept,decline}`, `GET /workspaces/invitations/{preview/:token,:token}` (`openLimiter`), `POST /workspaces/invitations/accept` (`openLimiter`), `POST /workspaces/:workspaceId/invitations` (`sendLimiter`), `POST /workspaces/:workspaceId/invitations/:membershipId/resend` (`sendLimiter`), `DELETE /workspaces/:workspaceId/invitations/:invitationId`, `GET\|POST\|DELETE /workspaces/:workspaceId/invite-link`, `GET\|POST\|DELETE /workspaces/:workspaceId/projects/:projectId/invite-link` | Public preview / Member / Admin     |
| **Teams**                | `GET\|POST /workspaces/:workspaceId/teams`, `GET /teams/:teamId`, `PATCH\|DELETE /teams/:teamId` (lead), `GET /teams/:teamId/members`, `POST /teams/:teamId/members` (lead), `DELETE /teams/:teamId/members/:userId` (lead), `PATCH /teams/:teamId/statuses` (lead)                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Member / Team / Lead                |
| **Issues**               | `GET /workspaces/:workspaceId/issues`, `GET\|POST /teams/:teamId/issues`, `GET\|PATCH\|DELETE /issues/:issueId`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Member / Team / Issue               |
| **Comments & Activity**  | `GET\|POST /issues/:issueId/comments`, `GET /issues/:issueId/activities`, `PATCH\|DELETE /comments/:commentId`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Issue / Comment                     |
| **Labels**               | `GET\|POST /workspaces/:workspaceId/labels`, `PATCH\|DELETE /labels/:labelId`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Workspace / Label                   |
| **Projects**             | `GET\|POST /workspaces/:workspaceId/projects`, `GET\|PATCH\|DELETE /projects/:projectId`, `GET /projects/:projectId/issues`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Workspace / Project                 |
| **Search & Views**       | `GET /workspaces/:workspaceId/search`, `GET\|POST /workspaces/:workspaceId/saved-views`, `GET\|PATCH\|DELETE /saved-views/:viewId`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Workspace / View                    |
| **Notifications & Push** | `GET /workspaces/:workspaceId/notifications`, `POST /workspaces/:workspaceId/notifications/read-all`, `PATCH /notifications/:notificationId/read`, `POST\|DELETE /notifications/push-token`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Workspace / Auth                    |
| **MCP**                  | `GET /mcp/sse`, `POST /mcp/messages`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `requireAuth` + session owner match |
| **GitHub**               | `POST\|DELETE /integrations/github/profile`, `POST /integrations/github/webhook` (HMAC), `GET /integrations/github/callback` (`githubPublicLimiter`, 302), `GET /workspaces/:workspaceId/integrations/github`, admin: `PATCH\|DELETE`, `POST /connect` (`403 GITHUB_VERIFICATION_REQUIRED`), `POST /import`, `GET /install-url`, `GET /oauth-url`, `GET /available-installations`, `POST /connect-verified`, `GET /repos`; issue links: `GET /issues/:issueId/links`, `POST /issues/:issueId/links/github`, `POST /issues/:issueId/links/github/retry`                                                                                                                                                                         | Mixed                               |

**Issue transaction & numbering (`issue.service.js`):** `runTransaction()` retries Prisma `P2034` up to 3 times with jittered backoff. Issue creation atomically increments `team.issueCounter` (`{ increment: 1 }`) using `Serializable` isolation when `projectId` is set. Best-effort GitHub push runs on create (deletes the created issue on `403`).

### 3.5 GitHub App Sync & Webhook Architecture (`modules/integrations/github/`)

- **Webhook signature:** `X-Hub-Signature-256` HMAC-SHA256 verified against `req.rawBody` via `crypto.timingSafeEqual`. Returns `503 GITHUB_DELIVERY_FAILED` if any mapped workspace fails.
- **Connection ownership & 7-day TTL (`github.connection.js`):** Stores `connectedById`, `ownerGithubId` (numeric), and `ownerVerifiedAt`. Daily recheck (`RECHECK_AFTER = 24h`) via `checkInstallationOwner()` (org requires active `admin` membership); throttled retry (`10m`); `PAUSE_AFTER = 7d` pauses sync and flags `needsReconnect` once expired. Revoked connections clear ownership fields (preserving `repoMappings`) and create a `github.disconnected` notification. Handles `installation_target.renamed` and `repository.renamed` atomically via `renameGithubPath()` raw SQL UPDATE on `issue_links`.
- **OAuth picker binding:** `install-url` / `oauth-url` sign HMAC state (`15m` TTL) bound to `SHA-256(X-Github-Browser-Key)`. Callback returns the picker token (`10m` TTL) in the URL `#picker=...` fragment so proxies never log it.
- **Echo prevention (`github.echo.js`, `github.service.js`):**
  - `github_outbound_writes` records `(issueLinkId, fingerprint)` (`issue:<sha256>` / `comment:<sha256>`, 24h retention) before outbound writes. Inbound webhooks from `<GITHUB_APP_SLUG>[bot]` / `performed_via_github_app` matching `isOwnWrite()` suppress only that workspace's echo. Non-echo issue updates call `forgetIssueWrites()`.
  - `github_comment_receipts` deduplicates inbound `issue_comment` via `createMany({ skipDuplicates: true })` inside a transaction with `comment.create`, and links outbound `commentId` so edits/deletes sync back without touching GitHub-authored comments.
  - First-push concurrency: `claimFirstPush()` reserves `externalId = ${repo}#pending:${issueId}` (`PUSH_TIMEOUT = 2m`); `adoptPendingPush()` captures the GitHub issue number if the webhook arrives before the HTTP response.
- **Visibility (`github.visibility.js`):** Non-owners see redacted `issue_links` (`restricted: true`) unless the connector is an active admin and sets `publishPermission: 'all_members'`.

### 3.6 Push Notifications (`modules/notifications/push.service.js`)

- `push_tokens` upserts by unique Expo token (`Expo(nent)PushToken[...]`, `ios` \| `android`); unregister deletes scoped by `(token, userId)`.
- `createNotification()` fires best-effort `void sendPushForNotification()` only when `db === prisma` and type is in `PUSH_ELIGIBLE_TYPES` (`issue.assigned`, `comment.created`).
- Delivery re-verifies recipient access (`getVisibleTeamIds`), sends generic titles/bodies (no private content), batches up to `100` to `https://exp.host/--/api/v2/push/send` (`5s` timeout), deletes tokens on `DeviceNotRegistered`, and polls `getReceipts` up to `3` attempts (`15s` unref'd delay) matching exact `(id, userId, token, updatedAt)` snapshots before deletion.

### 3.7 Environment Validation (`src/config/env.js`, Zod)

- Required: `DATABASE_URL`.
- Optional/defaulted: `NODE_ENV` (`development`), `PORT` (`5000`), `WEB_ORIGIN` (`http://localhost:5173`), `API_PUBLIC_URL`, `RENDER_EXTERNAL_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_PRIVATE_KEY`, `SESSION_SECRET` (min 16 chars), `SESSION_COOKIE_NAME` (`orbital.sid`), `COOKIE_SAME_SITE` (`lax` \| `strict` \| `none`).
- Refinements: (1) production forbids the default `SESSION_SECRET`; (2) `GITHUB_APP_ID` requires `GITHUB_APP_SLUG`; (3) production with `GITHUB_CLIENT_ID` requires `API_PUBLIC_URL` or `RENDER_EXTERNAL_URL`. Empty strings are stripped before validation.

---

## 4. MCP Server (`apps/mcp` & `/api/v1/mcp`)

- **Package:** `@orbital/mcp` (`bin/orbital-mcp.js`), depends on `@modelcontextprotocol/sdk ^1.32.2`, `dotenv`, `zod`.
- **Two transports:**
  1. **Standalone CLI (`apps/mcp`):** `--transport stdio` (default) or `--transport sse` (loopback `127.0.0.1:3001`, Host header allowlist, optional timing-safe `ORBITAL_MCP_AUTH_TOKEN`). Calls the REST API via `OrbitalClient` (`30s` timeout) using `Authorization: Bearer <ORBITAL_API_KEY>`.
  2. **Integrated API SSE (`GET /api/v1/mcp/sse`, `POST /api/v1/mcp/messages`):** Reuses `registerOrbitalTools` from `apps/mcp/src/tools.js`, authenticated via `requireAuth`, backed directly by `createServiceAdapter(req.user)` (no HTTP hop). Uses an in-memory `activeSessions` Map enforcing single-instance state and `session.userId === req.user.id`.
- **19 Tools:** `orbital_list_workspaces`, `orbital_get_workspace`, `orbital_list_members`, `orbital_list_teams`, `orbital_get_team`, `orbital_list_projects`, `orbital_get_project`, `orbital_create_project`, `orbital_update_project`, `orbital_search`, `orbital_list_issues`, `orbital_get_issue`, `orbital_create_issue`, `orbital_update_issue`, `orbital_delete_issue`, `orbital_list_comments`, `orbital_add_comment`, `orbital_list_labels`, `orbital_create_label`.
- **3 Prompts:** `triage_backlog`, `summarize_project`, `draft_issue`. (No MCP resources registered.)

---

## 5. Web Architecture (`apps/web`)

### 5.1 Provider Nesting & Routing (`src/main.jsx`, `src/app/App.jsx`)

- **Tree:** `StrictMode` → `ThemeFilters` + `App` → `BrowserRouter` (`v7_startTransition`, `v7_relativeSplatPath`) → `AuthProvider` → `WorkspaceProvider (key={user?.id})` → `MainApp` → `TeamProvider (key={currentWorkspace?.id})` → `IssueProvider (routeTeamKey, routeScope)` → `WorkspaceApp` (`AppShell`, `Routes`, `CommandMenuOverlay`, `NotificationInboxModal`).
- **Lazy-loaded views (11):** `LoginView`, `RegisterView`, `ResetPasswordView`, `WorkspaceOnboarding`, `WorkspaceOverviewView`, `SettingsMainView`, `TeamsListView`, `TeamDetailView`, `IssuesMainView`, `ProjectsMainView`, `AcceptInviteView` (wrapped in `Suspense` + `RouteLoadingSpinner`).
- **Pre-auth gates:** `/reset-password` renders before auth checks; unauthenticated routes cover `/login`, `/register`, `/invite/:token`; authenticated users with `pendingInviteToken` (query, path, or `sessionStorage.orbital_pending_invite_token`) render `AcceptInviteView`; users with 0 workspaces see pending-invite acceptance or `WorkspaceOnboarding`.
- **Workspace routes (`/:workspaceSlug/*`):** `index`/`overview`, `issues` / `all` (with optional `/:issueIdentifier`), `my-issues` (with optional `/:issueIdentifier`), `teams`, `projects` (`all`, `/:projectId`), `members`, `settings` (`/:tab`), `profile`, and team-scoped routes under `team/:teamKey/{all,views/issues,projects,issue/:issueIdentifier,:tab}`. Legacy flat paths redirect only when the first segment is not a workspace slug.

### 5.2 API Client (`src/lib/apiClient.js`)

- `BASE_URL = import.meta.env.VITE_API_URL || '/api/v1'`, `credentials: 'include'`, headers `Content-Type: application/json` and `X-Requested-With: XMLHttpRequest`.
- Automatically attaches `Authorization: Bearer <access_token>` from `supabase.auth.getSession()` when missing.
- Normalizes failures into `ApiError` (`code`, `status`, `details`; network errors get `status: 0`).
- Unwraps `{ data }` envelopes, defines a non-enumerable `data.data` self-reference, and forwards sibling `pagination` / `unreadCount`.

### 5.3 State & Caching Across 4 Contexts

| Context                | Keyed by                     | Caching & Concurrency Strategy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthContext.jsx`      | App root                     | `authSeqRef` guards stale `/auth/me` calls. Network errors never sign out (only `401`). `login`/`register` try Supabase first with API fallback. `signInWithOAuth` stores `orbital_oauth_return` (10m TTL). `logout` runs Supabase + `/auth/logout` via `Promise.allSettled`.                                                                                                                                                                                                                                                                                                                                                                                               |
| `WorkspaceContext.jsx` | `user?.id`                   | Persists `localStorage.orbital_last_workspace_id`. Refreshes roles silently on `visibilitychange`. Per-workspace caches for `members`, `labels`, `projects`, `teams` with `inFlightRef` deduplication (`<key>` / `<key>_force`) and `requestSeqRef` stale-write guards. No TTL — invalidated explicitly on mutation or `forceRefresh`.                                                                                                                                                                                                                                                                                                                                      |
| `TeamContext.jsx`      | `currentWorkspace?.id`       | Delegates to `WorkspaceContext.fetchWorkspaceTeams`. Uses `requestIdRef` and `loadedWorkspaceIdRef` to clear immediately on workspace switch while preserving teams during same-workspace refresh. Persists `orbital_last_team_<wsId>`.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `IssueContext.jsx`     | `routeTeamKey`, `routeScope` | Canonical `queryKey` (`JSON.stringify([ws, team, q, priority, status, effectiveAssignee, label, page, limit])`). Derives `effectiveAssigneeFilter = user?.id` synchronously on `routeScope === 'my-issues'`. Bounded in-memory SWR `Map` (`CACHE_MAX_ENTRIES = 25`, **`CACHE_TTL_MS = 30_000`**). Fresh hits return immediately; stale hits render immediately while revalidating (`isRefreshing`); misses return `EMPTY_LIST` so no stale rows flash. `pendingUpdates` Map serializes `PATCH /issues/:id` writes per issue. Mutations and workspace switches clear `cacheRef`. Page size persisted in `localStorage['orbital-issues-page-size']` (`1..100`, default `50`). |

### 5.4 Rich Text, Drag-and-Drop & 12-Theme CSS System

- **Editor (`components/common/RichDocumentEditor.jsx`):** TipTap (`@tiptap/react`, `@tiptap/starter-kit` h1–h3, `tiptap-markdown` with `html: false`, `@tiptap/extension-placeholder`), automatically falling back to raw markdown `<textarea>` mode when content contains images (`![`), task checkboxes, or tables.
- **Drag-and-drop (`components/kibo-ui/{kanban,list}.jsx`):** `@dnd-kit/core` + `@dnd-kit/sortable` (`PointerSensor` distance `6`, `KeyboardSensor`, `closestCenter`, `DragOverlay`).
- **12 themes (`src/lib/themes.js`, `src/styles/globals.css`, `src/styles/themes.css`):** `dark`, `light`, `system`, `sky-light`, `sky-dark`, `ink-light`, `ink-dark`, `sketch-lime`, `sketch-citrus`, `lagoon-dark`, `comic`, `retro`. `applyTheme(theme, origin)` uses View Transitions circular reveals (`650ms`, `steps(14)` for `retro`, respecting `prefers-reduced-motion`). Optional themes support `data-tint="sky|lavender|mint|cream"`, `data-folder`, and `data-window` card attributes.

### 5.5 Testing & Build (`apps/web`)

- **Vitest + Testing Library + jsdom:** **33** `*.test.*` files (`npm test --workspace=apps/web -- --run`). `src/test/setup.js` sets `asyncUtilTimeout: 4000`.
- **Vite (`vite.config.js`):** Dev server on `5173` proxying `/api` and `/health` → `http://localhost:5000`. Production `manualChunks`: `vendor`, `tiptap`, `lucide`.
- **Vercel (`vercel.json`):** Rewrites `/(.*)` → `/index.html` for client-side routing.

---

## 6. Mobile Architecture (`apps/mobile`)

### 6.1 Runtime, Native Modules & EAS Config (`app.json`, `eas.json`)

- **Versions:** Expo `~52.0.49`, React Native `0.76.9`, React `18.3.1`, Expo Router `~4.0.22`, `scheme: "orbital"`, Android package `com.orbital.skulk` (iOS bundle ID `com.orbital.app`).
- **EAS / OTA:** `runtimeVersion: "1.0.0"` (literal string for bare/prebuild compatibility), `updates.url` on Expo project `5e917fbb-512f-4022-9325-64f789d4308a`, profiles `development` (`developmentClient`), `preview` (internal Android APK, channel `preview`), `production` (store AAB, `autoIncrement: true`).
- **Plugins:** `expo-router`, `expo-secure-store`, `expo-splash-screen`, `expo-asset`, `expo-notifications`, `expo-font`.
- **Key native deps:** `@react-native-async-storage/async-storage@1.23.1`, `expo-secure-store`, `expo-notifications`, `expo-updates`, `expo-font`, `react-native-svg`, `react-native-screens`, `react-native-safe-area-context`.

### 6.2 Navigation & Provider Hierarchy (`src/app/_layout.jsx`, `(tabs)/_layout.jsx`)

- **Root tree:** `SafeAreaProvider` → `PersistQueryClientProvider` (`queryClient`, `asyncStoragePersister`, `maxAge: 24h`) → `AuthProvider` → `ThemedRoot` → `ThemeProvider` → `RootNavigator` + `ThemedSplash`.
- **Zero-flash theme boot:** `ThemedRoot` reads `SecureStore.getItem('orbital.lastTheme')` synchronously inside `useState` (persisting changes back to `SecureStore` so theme survives logout and cold launches).
- **Splash hold:** `ThemedSplash` holds for `fontsReady && !bootstrapping && minSplashDone` (`1200ms`), then fades out (`240ms`, instant under reduce-motion).
- **Auth-keyed workspace tree:** Once `session && user?.id`, mounts `<WorkspaceProvider key={user.id}>` → `AppStack` (which registers `usePushLogoutCleanup()` and `useNotificationTapListener()`).
- **Tabs (`(tabs)/_layout.jsx`):** `home` (Home / Overview, default), `index` (Issues), `inbox` (Inbox with live unread badge capped at `99+`), `search` (Search), `settings` (Settings), rendered with custom SVG **`NotchTabBar`**.
- **Stack screens:** `login`, `register`, `overview`, `issues/new`, `issues/[id]`, `workspaces/new`, `workspaces/settings`, `teams/index`, `teams/[id]`, `projects/index`, `projects/[id]`, `labels/index`, `integrations/github`, `integrations/api-keys`.

### 6.3 Auth, Storage & Request Guards

- **`src/lib/supabase.js`:** Uses `createChunkedSecureStore(SecureStore, 1800)` — splits values >`1800` chars across `<key>.__0..N` + `<key>.__chunks` (cleaning up legacy plain keys and stale excess chunks on overwrite/remove). Attaches `AppState` auto-refresh listener.
- **`src/context/AuthContext.jsx`:** OAuth opens via `Linking.openURL` returning to `orbital://login`. `handleOAuthUrl` parses `?error=`/`#error=` into `oauthError`, exchanges `?code=` via `exchangeCodeForSession`, or sets `#access_token`/`#refresh_token`. `registerBeforeSignOut` runs cleanup hooks raced against a `2500ms` timeout before `signOut({ scope: 'local' })` and `clearQueryCache()`.
- **Sequence guards & API client:** `authSequence.js` (monotonic `profileSeq`/`authEventSeq`), `workspaceSequence.js` (per-resource tokens + FIFO `serializeWrite`), and `apiClient.js` (`45s` timeout, Bearer token injection, `ApiError` normalization, `request()` / `requestEnvelope()`).

### 6.4 Persistent Query Caching (`src/lib/queryClient.js`)

- **`ISSUES_STALE_TIME`:** `30_000` (`30s`). **`METADATA_STALE_TIME`:** `300_000` (`5m`). **`QUERY_CACHE_GC_TIME`:** `24h`. Persisted to `AsyncStorage` under `orbital.queryCache.v1`.
- `useAppStateFocusManager()` connects `AppState === 'active'` to TanStack `focusManager`.
- **Issues tab (`(tabs)/index.jsx`):** `useInfiniteQuery` (`limit=25`, `sort=-updatedAt`, `300ms` debounced search, deduped by `idOf`, no `placeholderData` across scopes so `My`/`All` switches never flash stale rows). `handleMoveIssue` updates optimistically with rollback on error and invalidates `queryKeys.issuesRoot(workspaceId)`.
- **`WorkspaceContext.jsx`:** Caches `teams`, `members`, `labels`, and `projects` via `queryClient.fetchQuery` (`5m` TTL) while keeping existing `sequenceRef` guards; `retry(resource)` invalidates and refetches.
- **Sign-out / account switch:** Calls `clearQueryCache()` (`queryClient.clear()` + removes `orbital.queryCache.v1`).
- **Secondary screens:** `issues/[id].jsx` and `projects/[id].jsx` use per-loader sequence guards; `projects/[id].jsx` paginates `limit=100` with explicit error/Retry UI; `integrations/api-keys.jsx` renders selectable `<Text selectable>` for Android long-press copy.

### 6.5 Theming, Custom Components, Push & OTA

- **Fonts loaded (`_layout.jsx`):** `PixelifySans` (400/500/600), `Nunito` (500/600/700), `PlusJakartaSans` (400/500/600/700), plus monospace tabular numerals.
- **Custom components:** `ThemedSplash` (7 theme variants, reduce-motion aware), `NotchTabBar` (`72px` bar, `52px` floating bubble inside `72px` SVG cutout, keyboard auto-hide, `360ms` cubic transition), `RetroDots` (`retro` dots, `comic` halftone, `sketch` grid, `lagoon` waves with status-bar `maskTop`), `PixelSprite`, `IssuesBoard`, `IssueRow`, `EmptyState`, `PickerSheet`.
- **Push notifications (`pushNotifications.js`):** Physical device + EAS `projectId`, serialized enable/disable via `queuePromise` + `opGen`, `beforeSignOut` revocation hook with `orbital.pushPendingRemoval` retry queue, strict UUID deep-link validation + tap deduplication.
- **OTA updates (`settings.jsx`):** `Updates.checkForUpdateAsync()` → `fetchUpdateAsync()` → `Alert` prompt (`Later` / `Restart now`).

### 6.6 Test Suite (`apps/mobile/test/`)

Runs under pure Node (`node --test`, zero RN runtime required): **7 files, 50 tests** covering `apiClient` (13), `authSequence` (5), `issues` (9), `markdownChecklist` (8), `notifications` (9), `themeMode` (2), and `workspaceSequence` (4).

---

## 7. Build & Verification Commands

```bash
# Development (API + Web)
npm run dev

# Web
npm test --workspace=apps/web -- --run
npm run build --workspace=apps/web

# API
npm test --workspace=apps/api
npm run build --workspace=apps/api      # prisma generate
npm run db:migrate --workspace=apps/api # prisma migrate deploy

# Mobile
npm run lint --workspace=apps/mobile
npm test -w apps/mobile
npm run build -w apps/mobile            # Android bundle export
```
