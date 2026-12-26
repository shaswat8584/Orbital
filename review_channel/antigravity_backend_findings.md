# Reviewer A — Backend, Security, Database, GitHub Sync, MCP Audit (Problems Only)

> Full Phase 1 ruthless audit produced by Antigravity Reviewer A (`a6a70613-77a3-4682-8f78-4de5b8c7177f`). No source files were edited. No fixes or Phase 2 plans are included.

## CRITICAL

1. **Unverified GitHub profile linking enables identity hijacking & username squatting** — `github.service.js:104-116`, `github.routes.js:28`, `github.validation.js:15-19`, `schema.prisma:55-56`. Any authenticated user can POST an arbitrary `githubUsername`/`githubId` with zero OAuth verification, hijacking GitHub attribution across all workspaces and blocking the real owner via global `@unique`.
2. **Cross-tenant project oracle / stats DoS in MCP SSE `getProject`** — `apps/api/src/modules/mcp/serviceAdapter.js:116-119`, `project.service.js:112-135`. Calls `getProject(projectId)` without `workspaceId`; Prisma drops `undefined` from `where`, querying and running `calculateProjectStats` on another tenant's project before `assertWorkspaceAccess` throws `403`.
3. **Broken HTTP MCP client response unwrapping crashes `orbital_add_comment`, `orbital_create_label`, and breaks mutations** — `apps/mcp/src/client.js:50`, `128-148`, `apps/mcp/src/tools.js:140,161,295,353,390`. `OrbitalClient.request()` returns `json.data`, while comment/label endpoints return bare `{ comment }` / `{ label }` with no `data` wrapper (causing `TypeError`). `getIssue`, `updateIssue`, `createProject`, `updateProject` do not unwrap `.issue` / `.project`.
4. **Infinite / duplicate GitHub comment echo loop when `GITHUB_APP_SLUG` is unset** — `env.js:23`, `github.utils.js:61-71`, `github.service.js:876,1035-1054`. `GITHUB_APP_SLUG` is optional; `isBotEcho()` returns `false` whenever it is empty, and neither `app_id` nor `performed_via_github_app` is checked.

## HIGH

5. **Session fixation on user registration** — `auth.controller.js:21-24` assigns `req.session.userId` without `req.session.regenerate()`.
6. **In-memory Express session store & unbounded in-memory MCP SSE session map** — `app.js:69-70`, `mcp.routes.js:9-10`.
7. **GitHub OAuth `redirect_uri` built from untrusted `Host` header** — `github.controller.js:217,266`.
8. **Signed GitHub picker token exposed in URL query string & replayable for 10 min without re-verifying org admin rights** — `github.service.js:1200-1219,1255-1262`.
9. **`createIssue` orphans the created DB issue when outbound GitHub push returns `403`** — `issue.service.js:184-199`.
10. **`pushIssueToGithub` and `retryIssueGithubSync` swallow GitHub errors and return HTTP `201` / `200` with `{ syncError }`** — `github.service.js:487-520`, `github.controller.js:158,173`.
11. **`teamId`, `page`, and `limit` silently dropped in `orbital_list_issues` (SSE/HTTP MCP) and `GET /workspaces/:workspaceId/issues`** — `serviceAdapter.js:140-146`, `issue.validation.js:32-43`, `issue.controller.js:114-135`.
12. **Unvalidated `limit` and `page` in `GET /workspaces/:workspaceId/notifications` (DoS / `500` crash on negative `skip`)** — `notification.controller.js:6-7`, `notification.service.js:68-75`.
13. **Schema drift: partial unique index `workspace_invitations_pending_email_key` missing from `schema.prisma`** — `apps/api/prisma/sql/pending-invitations.sql:25-27`, `schema.prisma:122-136`.
14. **`linkGithubProfile` allows non-http(s) avatar URLs (`javascript:`, `data:`)** — `github.validation.js:18`.
15. **Concurrent `importSingleGithubIssue` / `issues.opened` webhook race wastes `issueCounter` and returns `500` on `P2002`** — `github.service.js:704-802`.
16. **Production `500` responses leak raw internal `err.message`** — `errorHandler.js:68-74`.
17. **`createProject` / MCP `serviceAdapter` bypasses Zod validation and disagrees on required `teamId`** — `project.validation.js:12`, `apps/mcp/src/tools.js:132`, `serviceAdapter.js:122-200`.

## MEDIUM

18. **Multi-installation GitHub config inconsistency (`get` merges mappings but takes `settings` from `serializedList[0]`; `patch` differs with/without `installationId`)** — `github.service.js:185-192,253-295`.
19. **Case-sensitive `getRepoMapping` vs case-insensitive `belongsToAccount`** — `github.service.js:35-38,132-136`.
20. **CRLF mismatch breaks `computeContentHash` deduplication** — `github.utils.js:21-24`, `github.service.js:532-536,974-982`.
21. **Webhook stale-event check silently fails on missing/invalid `githubUpdatedAt` (`NaN`)** — `github.service.js:970-972,467`.
22. **GitHub `listGithubIssues` / `listGithubPages` have no max page limit & no installation token caching** — `github.client.js:77-88,139-174`.
23. **`apiKey.createApiKey` lacks validation on `expiresInDays` (`1e20` → `500`) and `name` length; `validateApiKey` writes `last_used_at` on every request** — `apiKey.service.js:19-25,101-108`.
24. **`updateTeamStatuses` case-sensitive rename check & bulk `updateMany` skips GitHub sync** — `team.service.js:337-357`.
25. **`removeMemberFromWorkspace` leaves removed users assigned to issues and projects** — `workspace.service.js:560-601`.
26. **`deleteTeam` cascades issues/comments/links without GitHub delete sync** — `team.service.js:368-387`.
27. **`updateProject` silently ignores `teamId: null`; `listProjects` ignores `sort`; no DB unique constraint on project name** — `project.service.js:158-165,249`, `project.validation.js:35-46`.
28. **`calculateProjectStats` loads all project issues into memory** — `project.service.js:5-38`.
29. **`listIssues` filters `status` case-sensitively & sorts `priority` by Postgres enum order (`none` before `urgent`)** — `issue.service.js:469,488`, `schema.prisma:29-35`.
30. **N+1 queries, unbounded lists, and unindexed `ILIKE '%term%'` search** — `github.service.js:542-544,704-836`, `workspace.service.js:167,390-405`, `comment.service.js:97`, `activity.service.js:29`, `view.service.js:28`, `search.service.js:12-46`.
31. **CORS omits `X-Workspace-Id` though `requireIssueAccess` reads it** — `app.js:42`, `auth.js:272-273`.
32. **`updateLabel` skips duplicate-name check; `Label` unique constraint is case-sensitive** — `label.service.js:20-34,63-90`, `schema.prisma:260`.
33. **Missing tests on critical paths** (`apps/mcp/src/client.js`, unset `GITHUB_APP_SLUG`, concurrent import/webhook race).

## LOW

34. `getDatabaseStatus()` never reflects post-startup DB disconnects (`database/connection.js:3-37`).
35. `database/supabase.js:4` falls back to `SUPABASE_ANON_KEY` for `supabaseAdmin`.
36. `database/utils.js:44-56` `serialize()` mutates `toJSON` recursively with no cycle protection.
37. `listUserInstallations` (`github.client.js:244-252`) swallows org membership API errors silently.
38. `listWorkspaceMembers` (`workspace.service.js:194-201`) exposes live `invitationToken`s in bulk list.
39. `comment.service.js:116-184` never syncs comment edits/soft-deletes to GitHub.
40. Dead/ignored code: `syncSupabaseUser` (`auth.service.js:140-157`), `updateIssueSchema` `githubRepo`/`syncToGithub` (`issue.validation.js:28-29`), unsupported `view.validation.js:27-57` filters/sorts.
41. `apps/mcp/src/client.js:20-23` has no fetch timeout (`AbortSignal`).
42. `team.service.js:244-264` allows removing the last team lead.
43. Unauthenticated invitation preview exposes `inviter.email` (`workspace.routes.js:27-28`, `workspace.service.js:294`).
44. `handleGithubWebhook` returns `503` if one workspace fails, forcing GitHub to retry all mapped workspaces (`github.service.js:898-913`).
45. `connectWorkspace` route is a dead stub returning `403` (`github.controller.js:57-61`, `github.routes.js:46-50`).
46. `createWorkspace`/`createTeam` check-then-insert without mapping `P2002` to domain error codes (`workspace.service.js:35-48`, `team.service.js:64-76`).
47. `finishPendingInvitation` vs `listUserPendingInvitations` boundary mismatch (`gt` vs `gte`) (`workspace.service.js:322,455`).
