# Orbital Ruthless Code Review — Findings (Phase 1: Problems Only)

Scope audited: `apps/api/src`, `apps/api/prisma/schema.prisma`, `apps/mcp/src`, `apps/mcp/bin`, and `apps/web/src`.

---

## CRITICAL

### 1. Hosted MCP `POST /messages` fails on every request due to pre-consumed body stream
- **Location:** `apps/api/src/modules/mcp/mcp.routes.js:56` (with `apps/api/src/app.js:43-49`)
- **Concrete failure case:** Any MCP client connects to `GET /api/v1/mcp/sse` and sends a JSON-RPC request to `POST /api/v1/mcp/messages?sessionId=...`.
- **Why it breaks:** Global `express.json(...)` in `app.js:43-49` reads and consumes the `req` stream before `mcpRouter` runs. `mcp.routes.js:56` calls `session.transport.handlePostMessage(req, res)` without passing `req.body` as the 3rd `parsedBody` argument, causing `SSEServerTransport.handlePostMessage` to attempt reading the already-consumed stream and fail with `400` (`stream is not readable`).

---

## HIGH

### 2. Unverified GitHub profile linking enables user impersonation and unique-constraint DoS
- **Location:** `apps/api/src/modules/integrations/github/github.controller.js:10-30`, `apps/api/src/modules/integrations/github/github.validation.js:16-20`, `apps/api/src/modules/integrations/github/github.service.js:97-107`
- **Concrete failure case:** Any authenticated user calls `POST /api/v1/integrations/github/profile` with another user's `githubUsername` or `githubId`.
- **Why it breaks:** `linkGithubProfile` writes `githubUsername` and `githubId` directly to `prisma.user` with no GitHub OAuth or ownership verification. In shared workspaces, `resolveUserByGithubLogin` (`github.service.js:46-66`) attributes the victim's GitHub comments and issue assignments to the attacker's Orbital account. Because `User.githubUsername` and `User.githubId` are `@unique` (`apps/api/prisma/schema.prisma:55-56`), claiming another user's handle also blocks the real owner from linking and triggers a `P2002` conflict.

### 3. Unauthenticated local/network SSE server and unhandled async errors in `orbital-mcp`
- **Location:** `apps/mcp/bin/orbital-mcp.js:113-156`
- **Concrete failure case:** Running `orbital-mcp --transport sse` binds `127.0.0.1:3001` with `/sse` and `/messages`, or receives a malformed `req.url`/`Host` header or rejected `handlePostMessage` promise.
- **Why it breaks:** Neither `/sse` nor `/messages` checks authentication or `Host` / DNS-rebinding protection (`SSEServerTransport` is instantiated without `enableDnsRebindingProtection` or `allowedHosts`), allowing any local process or DNS-rebinding page to invoke destructive MCP tools (`orbital_delete_issue`, `orbital_create_issue`) using the server's `ORBITAL_API_KEY`. Additionally, the `async (req, res)` handler has no `try/catch`, so `new URL(...)` errors or transport rejections become unhandled promise rejections.

### 4. Concurrent `pushIssueToGithub` race creates duplicate GitHub issues and duplicate `IssueLink` rows
- **Location:** `apps/api/src/modules/integrations/github/github.service.js:412-495`
- **Concrete failure case:** Two concurrent `POST /api/v1/issues/:issueId/links/github` (or `pushIssueLink` + `retryIssueLink`) requests arrive for the same Orbital issue and repository.
- **Why it breaks:** `prisma.issueLink.findFirst` (`line 412`) runs outside any transaction or lock, followed by network I/O `githubClient.createGithubIssue` (`line 448`), followed by `prisma.issueLink.create` (`line 472`). Both concurrent requests see `existingLink === null`, create separate GitHub issues (e.g. `#101` and `#102`), and insert two distinct `IssueLink` rows because `externalId` differs (`owner/repo#101` vs `owner/repo#102`), bypassing the `(workspaceId, provider, type, externalId)` unique constraint.

### 5. Bot-echo loop and duplicate comments/issues when `GITHUB_APP_SLUG` is unset
- **Location:** `apps/api/src/modules/integrations/github/github.utils.js:58-68`, `apps/api/src/modules/integrations/github/github.service.js:886-888`
- **Concrete failure case:** `GITHUB_APP_SLUG` is unset (while `isGithubAppConfigured()` in `github.client.js:14-17` only checks `appId` and `privateKey`). Orbital posts a comment via `syncCommentToGithub`, and GitHub delivers an `issue_comment` webhook with `sender.type = "Bot"`.
- **Why it breaks:** `isBotEcho` returns `false` whenever `GITHUB_APP_SLUG` is empty, so `handleGithubWebhook` does not filter the bot's own webhook and inserts a duplicate echoed comment into Orbital.

### 6. Multi-admin GitHub ownership mismatch & silent sync/webhook breakage on admin demotion
- **Location:** `apps/api/src/modules/integrations/github/github.service.js:145-184`, `368-377`, `903-906`
- **Concrete failure case:** Admin A connects GitHub for a workspace, then Admin B tries to view/configure/push to GitHub, OR Admin A is demoted to `member` / removed from the workspace.
- **Why it breaks:**
  - `getWorkspaceGithubIntegration` (`line 166`) and `findInstallationForRepo` (`line 154`) filter by `connectedById: actorId`, so Admin B sees `integration: null` and cannot manage the workspace's connection.
  - `pushIssueToGithub` (`lines 368-370`) uses `findSyncInstallation` (workspace-wide) when `actorRole === 'member'`, but `findInstallationForRepo` (`connectedById === actorId`) for `admin`/`owner`, allowing a member to push to a repo that another admin gets `404` for.
  - `findSyncInstallation` (`line 162`) and `handleGithubWebhook` (`line 904`) require `isWorkspaceAdmin(workspaceId, inst.connectedById)`. If the connecting admin leaves or is demoted, all outbound sync and inbound webhooks silently stop.

### 7. Supabase auto-provisioning race & error swallowing turns valid JWTs into `401`
- **Location:** `apps/api/src/middleware/auth.js:34-61`
- **Concrete failure case:** Two concurrent requests arrive with a valid Supabase JWT for a first-time user, or a `users` row already exists with the same `email` under a different `id`.
- **Why it breaks:** Both concurrent requests see `user === null` and race to `prisma.user.create`. The losing request throws `P2002`, which `catch (err)` (`line 59`) logs as a warning and falls through to `401 UNAUTHORIZED`.

### 8. `supabaseAdmin` silently falls back to `SUPABASE_ANON_KEY`
- **Location:** `apps/api/src/database/supabase.js:4`
- **Concrete failure case:** `SUPABASE_SERVICE_ROLE_KEY` is unset while `SUPABASE_ANON_KEY` is set, and `POST /api/v1/auth/register` (`apps/api/src/modules/auth/auth.service.js:20`) calls `supabaseAdmin.auth.admin.createUser`.
- **Why it breaks:** Admin Auth APIs require the service role key; initializing `supabaseAdmin` with the anon key fails at runtime with `502 AUTH_SERVICE_ERROR`.

### 9. Unvalidated query parameters trigger unhandled `500` `PrismaClientValidationError`
- **Location:** `apps/api/src/modules/labels/label.controller.js:24-35`, `apps/api/src/modules/views/view.controller.js:24-36`, `apps/api/src/middleware/errorHandler.js:14-82`
- **Concrete failure case:** Sending `?teamId[]=a&teamId[]=b` to `GET /api/v1/workspaces/:workspaceId/labels` or `?scope[]=a&scope[]=b` to `GET /api/v1/workspaces/:workspaceId/saved-views`.
- **Why it breaks:** Neither controller validates `req.query` with Zod, passing a `string[]` directly into Prisma `where` filters expecting `String?` / `String`. `errorHandler` does not handle `PrismaClientValidationError` (which has no `err.code`), returning `500 INTERNAL_SERVER_ERROR`.

### 10. Unescaped `RegExp` crash on `:issueIdentifier` route parameter
- **Location:** `apps/web/src/features/issues/IssueListView.jsx:48`, `apps/web/src/features/issues/IssueBoardView.jsx:28`
- **Concrete failure case:** Navigating to a URL where `:issueIdentifier` contains regex metacharacters (e.g. `/workspace/issues/foo[1` or `/workspace/issues/(test)`).
- **Why it breaks:** `new RegExp(\`/${issueIdentifier}$\`)` constructs a regex directly from unescaped URL params (unlike `IssuesMainView.jsx:264`), throwing `SyntaxError: Invalid regular expression` and crashing the view.

---

## MEDIUM

### 11. Ambiguous issue identifier resolution across workspaces & blocked `x-workspace-id` CORS header
- **Location:** `apps/api/src/middleware/auth.js:250-291`, `apps/api/src/app.js:40`
- **Concrete failure case:** A user belonging to two workspaces that both have team key `ENG` requests `GET/PATCH/DELETE /api/v1/issues/ENG-1` without `?workspaceId=`, or a browser client attempts to send the `x-workspace-id` header.
- **Why it breaks:** `requireIssueAccess` queries `prisma.issue.findFirst({ where: { identifier: 'ENG-1', workspaceId: { in: allowedWorkspaceIds } } })` with no `orderBy`, returning an arbitrary workspace's `ENG-1`. Furthermore, `app.js:40` omits `x-workspace-id` from CORS `allowedHeaders`, blocking browser preflight requests that use that header.

### 12. `serviceAdapter.listIssues` silently drops `teamId`, `page`, and `limit`
- **Location:** `apps/api/src/modules/mcp/serviceAdapter.js:145-152` (vs `apps/api/src/modules/issues/issue.service.js:445-451`)
- **Concrete failure case:** Calling `orbital_list_issues` with `teamId`, `page`, or `limit` through the hosted API MCP server.
- **Why it breaks:** `serviceAdapter.listIssues` passes `{ workspaceId, filters: params }`, whereas `issueService.listIssues` reads `teamId` and `pagination: { page, limit }` as top-level parameters, silently ignoring `teamId`, `page`, and `limit`.

### 13. Unencoded URL parameters, missing `workspaceId` scoping, and unconditional `.json()` in `OrbitalClient`
- **Location:** `apps/mcp/src/client.js:21-38`, `57-185`
- **Concrete failure case:** Passing an identifier with `/`, `?`, `#`, or `..`, calling `createIssue(workspaceId, data)` with a `teamId` from a different workspace, or receiving a `204 No Content` / hung response.
- **Why it breaks:** Path and query parameters are interpolated without `encodeURIComponent` (allowing path traversal to unintended routes), `createIssue` ignores its `workspaceId` parameter and posts to `/teams/${data.teamId}/issues`, and `request()` lacks `AbortSignal.timeout` and calls `response.json()` unconditionally.

### 14. Post-commit `403` in `createIssue` leaves partial state persisted
- **Location:** `apps/api/src/modules/issues/issue.service.js:110-203`
- **Concrete failure case:** A member without GitHub publish permission calls `POST /api/v1/teams/:teamId/issues` with `syncToGithub: true`.
- **Why it breaks:** `runTransaction` (`lines 110-161`) commits the `Issue` and increments `team.issueCounter`, `recordActivity` (`line 164`) writes activity, and `createNotification` (`line 177`) notifies the assignee before `pushIssueToGithub` (`line 191`) throws `403 FORBIDDEN` (`line 199`). The client gets `403` while the issue, activity, and notification remain persisted.

### 15. Case-sensitive GitHub username lookup misses valid Orbital users
- **Location:** `apps/api/src/modules/integrations/github/github.service.js:46-50`, `102`
- **Concrete failure case:** User links `Octocat` in Orbital and GitHub webhook/import delivers `octocat` (or vice versa).
- **Why it breaks:** `linkGithubProfile` stores `githubUsername` with original casing, and `resolveUserByGithubLogin` uses `prisma.user.findUnique({ where: { githubUsername: login } })`, which is case-sensitive in PostgreSQL.

### 16. Null/undefined `comment.body` in GitHub `issue_comment` webhook causes `503`
- **Location:** `apps/api/src/modules/integrations/github/github.service.js:1129-1140`
- **Concrete failure case:** GitHub sends an `issue_comment` webhook with `payload.comment.body` as `null` or `undefined` for a mapped author.
- **Why it breaks:** `commentBody` is passed directly to `tx.comment.create` (`Comment.body` is non-null in `apps/api/prisma/schema.prisma:268`), failing with `503 GITHUB_DELIVERY_FAILED`.

### 17. Unbounded pagination, N+1 queries, and uncaught `P2002` in `importGithubIssues`
- **Location:** `apps/api/src/modules/integrations/github/github.service.js:694-863`, `apps/api/src/modules/integrations/github/github.client.js:131-147`
- **Concrete failure case:** Importing a repository with hundreds/thousands of issues, or a concurrent `issues.opened` webhook inserting an `IssueLink` mid-import.
- **Why it breaks:** `listGithubIssues` buffers all pages in memory with no cap, `importGithubIssues` executes up to 9 sequential DB queries per issue, and a concurrent `IssueLink` insert causes an uncaught `P2002` that aborts the entire import batch.

### 18. Unvalidated UUIDs in `serviceAdapter` throw raw Prisma `P2023` errors
- **Location:** `apps/api/src/modules/mcp/serviceAdapter.js:14-25`, `96-135`, `154-167`, `199-211`
- **Concrete failure case:** An MCP client passes a non-UUID string (e.g. a workspace slug) as `workspaceId`, `teamId`, or `projectId`.
- **Why it breaks:** Raw strings are passed into `@db.Uuid` filters without `isValidUUID(...)`, throwing raw `PrismaClientKnownRequestError` (`P2023`).

### 19. Duplicate pending invitation & duplicate project name race conditions
- **Location:** `apps/api/src/modules/workspaces/workspace.service.js:221-257`, `apps/api/prisma/schema.prisma:115-131`, `apps/api/src/modules/projects/project.service.js:67-105`, `apps/api/prisma/schema.prisma:187-206`
- **Concrete failure case:** Two concurrent `POST /invitations` for the same email or two concurrent `POST /projects` with the same name in the same team.
- **Why it breaks:** `WorkspaceInvitation` only has a non-unique `@@index([workspaceId, email])` (despite `workspace.service.js:255` catching `P2002`), and `Project` has no `@@unique` on `(workspaceId, teamId, name)` and checks duplicates outside a transaction.

### 20. Duplicate `labelIds` in `createIssue` / `updateIssue` cause false `400 INVALID_LABELS`
- **Location:** `apps/api/src/modules/issues/issue.service.js:88-107`, `316-335`
- **Concrete failure case:** Passing `labelIds: [validId, validId]`.
- **Why it breaks:** `findMany` returns 1 row, failing `validLabels.length !== data.labelIds.length` (`1 !== 2`).

### 21. Scale bottlenecks: full-table JS aggregation, missing indexes, unbounded lists, and in-memory session store
- **Location:**
  - `calculateProjectStats` (`apps/api/src/modules/projects/project.service.js:5-38`, `apps/api/src/modules/projects/project.controller.js:103`) loads every `Issue` row for a project into Node.js memory (and `getProjectIssues` calls `getProject` then discards the stats).
  - `apps/api/prisma/schema.prisma`: Missing indexes on `Issue(projectId)`, `Issue(workspaceId, updatedAt)`, `Issue(statusId)`, `Project(workspaceId, updatedAt)`, `WorkspaceMembership(userId)`, `WorkspaceInvitation(email)`, and `ApiKey(userId)`.
  - Unbounded `findMany` with no `take` limit in `activity.service.js:27-36`, `comment.service.js:97-106`, `label.service.js:49-62`, `team.service.js:40-58, 185-202`, `workspace.service.js:17-31, 165-206`, `view.service.js:29-43`, and `apiKey.service.js:45-55`.
  - `apps/api/src/app.js:58-72`: In-memory `express-session` `MemoryStore` leaks memory and breaks multi-instance deployments.

### 22. Frontend cross-workspace & auth race conditions (stale notifications, saved views, invite previews, `checkAuth`)
- **Location:**
  - `apps/web/src/app/App.jsx:406-416`: `unreadCount` is not reset on `currentWorkspace?.id` change and has no cancellation guard, leaking notification counts across workspaces.
  - `apps/web/src/app/App.jsx:158-167`: `invitePreview` is never cleared on token change/error and lacks cancellation.
  - `apps/web/src/app/App.jsx:100-121`, `242-246`: `orbital_pending_invite_token` in `localStorage` is only cleared in `finishInvitation`, hijacking future logins.
  - `apps/web/src/features/auth/AuthContext.jsx:15-45`: `checkAuth` has no cancellation/sequence guard, so an in-flight `/auth/me` resolving after `logout()` restores the logged-out user.
  - `apps/web/src/features/issues/SavedViewSelector.jsx:24-35`: `views` and `activeViewId` are not cleared on `currentWorkspace?.id` change and `loadViews` has no cancellation guard.
  - `apps/web/src/features/workspace/WorkspaceContext.jsx:394-413`: `invalidateWorkspace*` helpers delete cache entries without superseding `inFlightRef` / `requestSeqRef`, allowing in-flight reads to re-populate stale data.

### 23. Frontend runtime crashes & navigation bugs
- **Location:**
  - `apps/web/src/features/issues/IssuesMainView.jsx:615-626`: `onNavigateIssue` hardcodes `/${slug}/issues/...`, losing team or `my-issues` route scope when clicking Next/Previous in `IssueDetailModal`.
  - `apps/web/src/features/labels/LabelManagerModal.jsx:78-84, 97, 118`: Pushes `res.label` without fallback, crashing at `l.name.toLowerCase()` if `res.label` is `undefined`.
  - `apps/web/src/features/comments/IssueActivityTimeline.jsx:67-73, 142` (`CommentComposer.jsx:25`): Appends `res.comment` without guard, crashing at `item.isDeleted` if `undefined`.
  - `apps/web/src/features/teams/TeamDetailView.jsx:108-113`: Assumes `/members` responses are bare arrays and lacks unmount cancellation.
  - `apps/web/src/components/layout/AppShell.jsx:480` & `apps/web/src/features/workspace/WorkspaceOverviewView.jsx:40-44`: Unchecked `ws.slug` / `membership.workspace.slug` dereferences on invite acceptance.
  - `apps/web/src/features/search/CommandMenuOverlay.jsx:197-214`: `selectedIndex` is not clamped when async `searchResults` shrink `allItems`, causing `Enter` to silently fail.

---

## LOW

### 24. Session fixation on `register`
- **Location:** `apps/api/src/modules/auth/auth.controller.js:20-23`
- **Why it breaks:** `register` assigns `req.session.userId` without calling `req.session.regenerate(...)` (unlike `login` at `lines 49-57`).

### 25. Case-variant duplicate labels & race in `createLabel` / `updateLabel`
- **Location:** `apps/api/src/modules/labels/label.service.js:21-46`, `64-100`, `apps/api/prisma/schema.prisma:253`
- **Why it breaks:** Non-transactional `findFirst` in `createLabel` and no case-insensitive check in `updateLabel` allow `"Bug"` and `"bug"` to coexist in Postgres.

### 26. Synchronous `UPDATE` on every API-key request & sequential transaction loops
- **Location:** `apps/api/src/modules/apiKeys/apiKey.service.js:97-105`, `apps/api/src/modules/workspaces/workspace.service.js:372-390`, `apps/api/src/modules/issues/issue.service.js:343-345`
- **Why it breaks:** `validateApiKey` writes `lastUsedAt` inline on every authenticated request; `acceptWorkspaceInvitation` and `updateIssueRecord` run sequential `await` DB writes inside transaction loops.

### 27. `createWorkspace` auto-slug race
- **Location:** `apps/api/src/modules/workspaces/workspace.service.js:34-55`
- **Why it breaks:** Concurrent `createWorkspace` calls with the same name and no explicit slug collide on `slug` (`P2002` -> `409`).

### 28. Partial failure on GitHub status label deletion marks successful sync as failed
- **Location:** `apps/api/src/modules/integrations/github/github.client.js:114-118`
- **Why it breaks:** If a `DELETE` for an old `status:*` label returns `404` after the issue `PATCH` succeeded, `githubFetch` throws and marks `IssueLink.syncError`.

### 29. Signed `pickerToken` exposed in OAuth redirect query string
- **Location:** `apps/api/src/modules/integrations/github/github.service.js:1318`
- **Why it breaks:** `?github=pick&picker=...` exposes the signed token in browser history, `Referer` headers, and access logs.

### 30. Minor frontend UX, routing, and `AGENTS.md` compliance bugs
- **Location:**
  - `apps/web/src/features/issues/IssuesMainView.jsx:231`: `currentWorkspace.slug` lacks optional chaining when `currentWorkspace` is `null`.
  - `apps/web/src/features/issues/IssueDetailModal.jsx:191, 225, 255, 280, 303, 508`: Uses `issue.id` instead of `issue.id || issue._id`.
  - `apps/web/src/features/issues/IssueDetailModal.jsx:269-271`: Unhandled `clipboard.writeText` rejection sets `copiedLink` to `true` even on failure.
  - `apps/web/src/features/profile/UserProfileSettingsView.jsx:230-239`: Failed avatar `<img>` sets `display: none` permanently without resetting when `avatarUrl` changes.
  - `apps/web/src/features/teams/TeamCreateModal.jsx:18-27`: Retains stale form inputs and errors across close/reopen.
  - `apps/web/src/features/notifications/NotificationInboxModal.jsx:103-112`: Missing `Escape` key handler and user-facing error state on `markAllRead`.
  - `apps/web/src/app/App.jsx:350-357`: `getActiveSectionFromPath` matches `/team/` before `/projects`, mis-highlighting sidebar on `/:workspaceSlug/team/:teamKey/projects`.
  - `apps/web/src/features/issues/SavedViewSelector.jsx:150`: Uses `bg-accent/15 text-accent` tint wash instead of `bg-surface-active text-text-primary` (`AGENTS.md` Pass 2).
  - Title Case instead of sentence case (`AGENTS.md` Pass 4) in `AppShell.jsx:103-107`, `IssuesMainView.jsx:280-285`, `SettingsMainView.jsx:47-51`, `UserProfileSettingsView.jsx:190,198`, `ApiKeysSettingsView.jsx:143`, `WorkspaceMembersView.jsx:575`, `WorkspaceOverviewView.jsx:127,192`, and `ProjectModal.jsx:9`.

### 31. Dead and duplicated code
- **Location:**
  - Dead exports: `getUserById` (`apps/api/src/modules/auth/auth.service.js:111-125`) and `syncSupabaseUser` (`apps/api/src/modules/auth/auth.service.js:140-157`) are never imported or called.
  - Ignored fields/args: `updateIssueSchema` (`apps/api/src/modules/issues/issue.validation.js:24-25`) accepts `githubRepo` and `syncToGithub` which `updateIssue` ignores; `project.controller.js:76` passes `actorId` which `project.service.js:228` ignores.
  - Duplicated `createOrbitalMcpServer` in `apps/api/src/modules/mcp/mcpServer.js:1-14` and `apps/mcp/src/server.js:1-14`.
  - Duplicated `require*Access` middleware in `comment.routes.js:14-64`, `label.routes.js:12-62`, `project.routes.js:7-50`, and `view.routes.js:7-48`.
  - Duplicated `formatTimestamp` in `IssueListView.jsx:30-45`, `IssueActivityTimeline.jsx:23-38`, and `NotificationInboxModal.jsx:14-29`; `PRESET_COLORS` in `LabelManagerModal.jsx:8-17` and `LabelSelector.jsx:6-15`; OAuth SVG buttons in `LoginView.jsx:276-325` and `RegisterView.jsx:160-209`.
