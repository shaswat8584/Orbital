# Orbital — Combined Problems Report (Phase 1 Only)

> **STRICTLY PHASE 1: PROBLEMS ONLY.**
> Produced by Antigravity **Reviewer A** (Backend, Security, Database, GitHub Sync, MCP) and **Reviewer B** (Frontend, State, Routing, Workspace Isolation, UX, Tests) communicating directly to cross-verify API contracts, security flaws, and races.
> **Zero source code was edited. Zero solutions or step-by-step fixes are included here.**
> *(To also include Codex's review before Phase 2, have Codex write `d:\Orbital\review_channel\codex_findings.md` and merge into this document.)*

---

## Executive Summary

| Severity | Count | Key Themes |
|---|---:|---|
| **CRITICAL** | **4** | Identity hijacking (unverified GitHub profile link), cross-tenant project oracle in MCP, broken MCP HTTP client crashes, infinite GitHub comment echo loop |
| **HIGH** | **25** | Session fixation, cross-user/cross-workspace leaks, OAuth Host/token risks, swallowed GitHub sync errors, missing validation/DoS, crashes, broken `all_members` GitHub policy |
| **MEDIUM** | **31** | Multi-installation config mismatch, CRLF hash loop, race conditions, N+1/unbounded queries, form/modal bugs, missing rollback & error feedback |
| **LOW** | **18** | Dead code, silent error swallowing, a11y/contrast, duplication, missing test suites |

---

## 1. CRITICAL (Ship-Stoppers & Security Disasters)

1. **Unverified GitHub profile linking enables identity hijacking & username squatting** *(Cross-verified A+B)*
   - `apps/api/src/modules/integrations/github/github.service.js:104-116`, `github.routes.js:28`, `github.validation.js:15-19`, `schema.prisma:55-56`, `apps/web/src/features/profile/UserProfileSettingsView.jsx:127-136`
   - Any authenticated user can submit `{ "githubUsername": "teammate-login" }` with zero OAuth verification. Because `githubUsername` and `githubId` are globally `@unique`, an attacker hijacks creator/assignee/comment attribution across all workspaces and blocks the real owner from linking.
2. **Cross-tenant project oracle & resource exhaustion in MCP SSE `getProject`** *(A)*
   - `apps/api/src/modules/mcp/serviceAdapter.js:116-119`, `apps/api/src/modules/projects/project.service.js:112-135`
   - Calls `getProject(projectId)` without `workspaceId`. Prisma drops `undefined` from `where`, querying and computing `calculateProjectStats()` for foreign-tenant projects before throwing `403` (missing IDs return `404`).
3. **Broken HTTP MCP client response unwrapping crashes `orbital_add_comment` & `orbital_create_label` and corrupts mutations** *(A)*
   - `apps/mcp/src/client.js:50,128-148`, `apps/mcp/src/tools.js:140,161,295,353,390`, `comment.controller.js:23`, `label.controller.js:20`
   - `OrbitalClient.request()` always returns `json.data`, while comment/label endpoints return bare `{ comment }` / `{ label }` with no `data` wrapper (causing `TypeError`). `getIssue`, `updateIssue`, `createProject`, and `updateProject` do not unwrap `.issue`/`.project`, outputting `undefined`.
4. **Infinite / duplicate GitHub comment echo loop when `GITHUB_APP_SLUG` is unset** *(A)*
   - `apps/api/src/config/env.js:23`, `github.utils.js:61-71`, `github.service.js:876,1035-1054`
   - `GITHUB_APP_SLUG` is optional; `isBotEcho()` returns `false` when unset, and neither `app_id` nor `performed_via_github_app` is checked. Every synced comment echoes back as a duplicate comment attributed to the fallback creator.

---

## 2. HIGH (Security, Data Loss, Crashes, Cross-Workspace Leaks)

### Auth, Sessions & Security
5. **Session fixation on user registration** — `auth.controller.js:21-24` sets `req.session.userId` without `req.session.regenerate()`. *(A)*
6. **Global `localStorage`/`sessionStorage` invite token causes cross-user hijack + unguarded writes** — `apps/web/src/app/App.jsx:104-135,276-297`. User B signing in on the same browser inherits User A's `orbital_pending_invite_token`. Lines `126-135` throw uncaught exceptions if storage is restricted. *(B)*
7. **GitHub OAuth `redirect_uri` constructed from untrusted `Host` header** — `github.controller.js:217,266`. *(A)*
8. **Signed GitHub picker token exposed in URL query string & replayable for 10 min without re-verifying org admin status** — `github.service.js:1200-1219,1255-1262`. *(A)*
9. **`linkGithubProfile` allows non-http(s) `githubAvatar` URLs (`javascript:`, `data:`)** — `github.validation.js:18`. *(A)*
10. **In-memory Express session store & unbounded MCP SSE `Map()` break on restart / multi-instance** — `app.js:69-70`, `mcp.routes.js:9-10`. *(A)*
11. **Production `500` responses leak raw internal `err.message`** — `errorHandler.js:68-74`. *(A)*
12. **`AuthContext.register` double-registers on post-signup sync failure & `checkAuth` lacks cancellation** — `AuthContext.jsx:14-27,62-84`. Plaintext password falls back to legacy `POST /auth/register` after Supabase signup succeeded; stale `GET /auth/me` overwrites `user` after logout/login. *(B)*

### Cross-Workspace Isolation & State Races
13. **Workspace cache `requestSeqRef` collision on logout/re-login allows stale cross-user data injection** — `WorkspaceContext.jsx:69,142-370`. Resetting `requestSeqRef.current = {}` lets an old user's in-flight `seq = 1` request pass `=== 1` for the next user. *(B)*
14. **Cross-workspace mutation leak in `IssueContext`** — `IssueContext.jsx:48-63,144-169`. `createIssue`, `updateIssue`, and `deleteIssue` never verify workspace identity or request generation before mutating state; `loadedTeam` is not reset when `teamFilter === ''`. *(B)*
15. **`IssueActivityTimeline` races on issue switch, swallows errors, and can push `undefined` into state** — `IssueActivityTimeline.jsx:50-75,83-112,150-156`. *(B)*
16. **Non-admin members never see GitHub publish controls even when `publishPermission === 'all_members'`** *(Cross-verified A+B)* — `GET /workspaces/:wsId/integrations/github` returns `{ integration: null, integrations: [] }` to non-admins, breaking `all_members` end-to-end.

### GitHub Sync & Data Integrity
17. **`createIssue` orphans DB issue when outbound GitHub push returns `403`** — `issue.service.js:184-199`. Retries create duplicate issues. *(A)*
18. **`pushIssueToGithub` and `retryIssueGithubSync` swallow GitHub errors, returning HTTP `201`/`200` with `{ syncError }`, and UI ignores `link.syncError`** *(Cross-verified A+B)* — `github.service.js:487-520`, `github.controller.js:158,173`, `IssueDetailModal.jsx:276-318`.
19. **Multi-installation GitHub configs silently dropped in `IssueCreateModal` & `IssueDetailModal`** — `IssueCreateModal.jsx:139-145`, `IssueDetailModal.jsx:191-196`. Only read singular `res.integration` (ignoring `res.integrations`). *(B)*
20. **Cross-save refetch loop & error-clearing race in `IssueDetailModal`** — `IssueDetailModal.jsx:172-206,276-318`. Effect depends on the entire `issue` object instead of `issue.id`. *(B)*
21. **Concurrent `importSingleGithubIssue` / `issues.opened` webhook race wastes `issueCounter` and returns `500` on `P2002`** — `github.service.js:704-802`. *(A)*
22. **Schema drift: `workspace_invitations_pending_email_key` partial unique index missing from `schema.prisma`** — `apps/api/prisma/sql/pending-invitations.sql:25-27`, `schema.prisma:122-136`. *(A)*

### API Validation, Crashes & Broken Contracts
23. **`teamId`, `page`, and `limit` silently dropped in `orbital_list_issues` (SSE/HTTP MCP) and `GET /workspaces/:wsId/issues`** — `serviceAdapter.js:140-146`, `issue.validation.js:32-43`, `issue.controller.js:114-135`. *(A)*
24. **Unvalidated `limit` and `page` in `GET /workspaces/:wsId/notifications` (DoS / `500` on negative `skip`)** — `notification.controller.js:6-7`, `notification.service.js:68-75`. *(A)*
25. **`createProject` / MCP `serviceAdapter` bypasses Zod validation and disagrees on required `teamId`** — `project.validation.js:12`, `apps/mcp/src/tools.js:132`, `serviceAdapter.js:122-200`. *(A)*
26. **Uncaught `TypeError` when invitation/workspace API response omits `workspace`** — `AcceptInviteView.jsx:57-59`, `App.jsx:188-193`, `WorkspaceCreateModal.jsx:127-130` → `AppShell.jsx:479`, `WorkspaceOverviewView.jsx:43-51`. *(B)*
27. **`SettingsMainView` substring path matching breaks for slugs containing `profile`, `members`, or `workspace`** — `SettingsMainView.jsx:16-43`. *(B)*
28. **`AppShell` crashes if `activeSection` prop is omitted & theme toggle never persists to server** — `AppShell.jsx:84-96,467`, `lib/utils.js:8-10` (`applyTheme('system')` hardcodes `'dark'`). *(B)*
29. **Unescaped regex in `cleanPath` crashes `IssueBoardView` and `IssueListView` on special URL chars** — `IssueBoardView.jsx:23-25`, `IssueListView.jsx:46-48`. *(B)*

---

## 3. MEDIUM (Logic Bugs, Races, Scale, Broken UX, Missing Tests)

### Backend
30. **Multi-installation GitHub config inconsistency (`get` merges mappings but takes `settings` from `serializedList[0]`; `patch` differs with/without `installationId`)** — `github.service.js:185-192,253-295`. *(A)*
31. **Case-sensitive `getRepoMapping` vs case-insensitive `belongsToAccount`** — `github.service.js:35-38,132-136`. *(A)*
32. **CRLF mismatch breaks `computeContentHash` deduplication** — `github.utils.js:21-24`, `github.service.js:532-536,974-982`. *(A)*
33. **Webhook stale-event check silently fails on missing/invalid `githubUpdatedAt` (`NaN`)** — `github.service.js:970-972,467`. *(A)*
34. **GitHub `listGithubIssues` / `listGithubPages` have no max page limit & no installation token caching** — `github.client.js:77-88,139-174`. *(A)*
35. **`apiKey.createApiKey` lacks bounds on `expiresInDays` (`1e20` → `500`) and `name` length; `validateApiKey` writes `last_used_at` on every request** — `apiKey.service.js:19-25,101-108`. *(A)*
36. **`updateTeamStatuses` case-sensitive rename check & bulk `updateMany` skips GitHub sync** — `team.service.js:337-357`. *(A)*
37. **`removeMemberFromWorkspace` leaves removed users assigned to issues and projects** — `workspace.service.js:560-601`. *(A)*
38. **`deleteTeam` cascades issues/comments/links without GitHub delete sync** — `team.service.js:368-387`. *(A)*
39. **`updateProject` silently ignores `teamId: null`; `listProjects` ignores `sort`; no DB unique constraint on project name** — `project.service.js:158-165,249`, `project.validation.js:35-46`. *(A)*
40. **`calculateProjectStats` loads all project issues into memory** — `project.service.js:5-38`. *(A)*
41. **`listIssues` filters `status` case-sensitively (confirmed vs `issueWorkflow.js:24`) & sorts `priority` by Postgres enum order (`none` before `urgent`)** *(Cross-verified A+B)* — `issue.service.js:469,488`, `schema.prisma:29-35`.
42. **N+1 queries, unbounded lists, and unindexed `ILIKE '%term%'` search** — `github.service.js:542-544,704-836`, `workspace.service.js:167,390-405`, `comment.service.js:97`, `activity.service.js:29`, `view.service.js:28`, `search.service.js:12-46`. *(A)*
43. **CORS omits `X-Workspace-Id` though `requireIssueAccess` reads it** — `app.js:42`, `auth.js:272-273`. *(A)*
44. **`updateLabel` skips duplicate-name check; `Label` unique constraint is case-sensitive** — `label.service.js:20-34,63-90`, `schema.prisma:260`. *(A)*

### Frontend
45. **`GithubIntegrationsSettings` StrictMode double-fetch & fallback policy confusion across installations** — `GithubIntegrationsSettings.jsx:108,196-202,241-263,368-371,828`. *(B)*
46. **`WorkspaceApp` unread count leak, missing `inv.membershipId` key fallback, `401` on pending invites calls `logout()`, literal `'/workspace/...'` redirect** — `App.jsx:153-163,455-466,480,581-606`. *(B)*
47. **`apiClient.js` mutates responses with circular `.data` self-reference, discards non-JSON errors, calls `getSession()` on every request** — `apiClient.js:33-42,55-68,72-101`. *(B)*
48. **`WorkspaceSettingsView` slug-change redirect races with `WorkspaceRouteSync` & stale form inputs** — `WorkspaceSettingsView.jsx:23-28,40-51`. *(B)*
49. **`TeamDetailView` wipes unsaved edits on `currentTeam` refresh & lacks cancellation in `loadMembers`** — `TeamDetailView.jsx:105-128,153-164`. *(B)*
50. **`TeamCreateModal` does not reset on close, lacks Escape key, overwrites 1–3 char custom keys** — `TeamCreateModal.jsx:12-42`. *(B)*
51. **`TeamContext.createTeam` & `deleteTeam` lack null/workspace-switch guards** — `TeamContext.jsx:100-112,127-135`. *(B)*
52. **`IssuesMainView` drops route scope on prev/next navigation, shows page count instead of total, double-fetches on filter change** — `IssuesMainView.jsx:127-205,283,597-605`. *(B)*
53. **`IssueCreateModal` nests invalid HTML `<form>` inside `<form>`, re-binds `Cmd+Enter` every render, closes on Escape while submitting** — `IssueCreateModal.jsx:213-223,321-331,337,604`. *(B)*
54. **`IssueDetailModal` label toggle lacks rollback, clipboard copy lies on rejection, pending invites appear as assignees** — `IssueDetailModal.jsx:242-249,264-273,445-456,551-557,601-606` (also `IssueCreateModal.jsx:567-573`, `ProjectModal.jsx:280-284`). *(B)*
55. **`ProjectDetailView` & `ProjectModal` missing cancellation, `Invalid Date` crash, response-shape mismatch, unclamped progress bar** — `ProjectDetailView.jsx:64-92,127-139`, `ProjectModal.jsx:39-41,111,117-122`, `ProjectListView.jsx:239`. *(B)*
56. **`LabelManagerModal` & `LabelSelector` crash risk on `res.label`, silent errors, missing Escape** — `LabelManagerModal.jsx:49-53,68-70,77-99`, `LabelSelector.jsx:47-63`. *(B)*
57. **`SavedViewSelector` leaks views across workspace switches & swallows errors** — `SavedViewSelector.jsx:21-33,88-98`. *(B)*
58. **`NotificationInboxModal` scrapes issue IDs via regex from title, swallows errors, lacks Escape** — `NotificationInboxModal.jsx:63-71,88-143`. *(B)*
59. **`CommandMenuOverlay` swallows search errors & leaves `selectedIndex` out of bounds** — `CommandMenuOverlay.jsx:49,88-99,194-200`. *(B)*
60. **`ApiKeysSettingsView` sends `expiresInDays: 0`, uses `window.confirm`/`alert`, lacks dialog a11y, hardcodes `localhost:5000`; `WorkspaceCreateModal` stuck spinner; `RichDocumentEditor` null-ref; `LoginView`/`RegisterView` bfcache & invite-email snapback; `WorkspaceRouteSync` blank `null`; `WorkspaceMembersView` uncleaned timers; keyboard a11y gaps** — see full line refs in `antigravity_frontend_findings.md` items #28–#34. *(B)*

---

## 4. LOW (Hardening, Dead Code, Test Gaps, Duplication)

- **Backend (`antigravity_backend_findings.md` #33–#47):**
  - `getDatabaseStatus()` never reflects post-startup disconnects (`database/connection.js:3-37`).
  - `database/supabase.js:4` falls back to `SUPABASE_ANON_KEY` for `supabaseAdmin`.
  - `database/utils.js:44-56` `serialize()` mutates `toJSON` recursively with no cycle protection.
  - `listUserInstallations` (`github.client.js:244-252`) swallows org membership errors silently.
  - `listWorkspaceMembers` (`workspace.service.js:194-201`) exposes live `invitationToken`s in bulk list.
  - `comment.service.js:116-184` never syncs edits/soft-deletes to GitHub.
  - Dead/ignored code: `syncSupabaseUser`, `updateIssueSchema` `githubRepo`/`syncToGithub`, unsupported `view.validation.js` filters/sorts, `connectWorkspace` dead `403` stub.
  - `apps/mcp/src/client.js:20-23` has no fetch timeout (`AbortSignal`).
  - `team.service.js:244-264` allows removing last team lead.
  - Unauthenticated invite preview exposes `inviter.email` (`workspace.routes.js:27-28`).
  - `handleGithubWebhook` returns `503` if one workspace fails, forcing retries for all mapped workspaces (`github.service.js:898-913`).
  - `createWorkspace`/`createTeam` check-then-insert without mapping `P2002`.
  - `finishPendingInvitation` vs `listUserPendingInvitations` `gt` vs `gte` mismatch.
  - Missing tests for `apps/mcp/src/client.js`, unset `GITHUB_APP_SLUG`, and concurrent import/webhook races.
- **Frontend (`antigravity_frontend_findings.md` #35–#38):**
  - `vite.config.js:24` `manualChunks` references non-direct dep `@tiptap/core`.
  - `LabelBadge.jsx:15` hardcodes light-theme-unfriendly `color: '#E6E8EB'`.
  - Duplicated helpers: `formatTimestamp` (3 files), `PRESET_COLORS` (2 files), `claudeConfig`/`cursorConfig`.
  - Missing tests for `AuthContext`, `TeamContext`, `WorkspaceRouteSync`, `WorkspaceSettingsView`, `WorkspaceOnboarding`, `WorkspaceOverviewView`, `ApiKeysSettingsView`, `IssueBoardView`, `IssueListView`, `SavedViewSelector`, `IssueActivityTimeline`, `LabelManagerModal`, `LabelSelector`, `ProjectModal`, `lib/inviteUtils`, `lib/utils`.
