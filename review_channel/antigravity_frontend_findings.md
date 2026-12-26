# Reviewer B Findings — Frontend, State Management, Routing, Workspace Isolation, UX & Tests

Scope audited: `apps/web/src/main.jsx`, `app/App.jsx`, `lib/*`, `features/auth/*`, `features/workspace/*`, `features/teams/*`, `features/issues/*`, `features/projects/*`, `features/settings/*`, `features/profile/*`, `features/comments/*`, `features/labels/*`, `features/notifications/*`, `features/search/*`, `components/layout/AppShell.jsx`, `components/common/RichDocumentEditor.jsx`, `components/kibo-ui/{kanban,list,snippet}.jsx`, `package.json`, `vercel.json`, `vite.config.js`, `index.html`, `public/_redirects`.

No files were edited. Only problems are documented below.

## HIGH

1. **Pending invite token stored globally in `localStorage`/`sessionStorage` without user scoping (cross-user hijack) + unguarded storage writes** — `apps/web/src/app/App.jsx:104-121`, `126-135`, `276-297`. User A visits `/invite/<token>`, token is saved globally under `orbital_pending_invite_token` in both storages; User B later signing in on the same browser is hijacked into `AcceptInviteView` for User A's token. Lines `126-135` also lack `try/catch`.
2. **Uncaught `TypeError` when invitation API response omits `workspace`** — `AcceptInviteView.jsx:57-59`, `App.jsx:188-193`, `WorkspaceCreateModal.jsx:127-130` → `AppShell.jsx:479`, `WorkspaceOverviewView.jsx:43-51`.
3. **Multi-installation GitHub configs silently dropped in issue create/detail modals** — `IssueCreateModal.jsx:139-145`, `IssueDetailModal.jsx:191-196`. Only read singular `res?.integration ?? res?.data?.integration ?? null`, ignoring plural `integrations[]`.
4. **Cross-save refetch loop & error-clearing race in `IssueDetailModal`** — `IssueDetailModal.jsx:172-206`, `276-318`. Effect depends on the entire `issue` object instead of `issue.id`, refetching links/GitHub config on every edit and wiping `ghError`. `handlePushToGithub`/`handleRetryGithubSync` lack unmount/issue-change guards.
5. **Workspace cache `requestSeqRef` collision on logout/re-login allows stale cross-user data injection** — `WorkspaceContext.jsx:69`, `142-370`. Resets `requestSeqRef.current = {}` so an old user's in-flight `seq = 1` request can pass `=== 1` after a new user starts fetching the same `wsId`.
6. **Cross-workspace state mutation risk in `IssueContext` mutations** — `IssueContext.jsx:48-63`, `144-169`. `createIssue`, `updateIssue`, and `deleteIssue` do not check workspace identity or request generation before updating state; `loadedTeam` is not reset on workspace switch when `teamFilter === ''`.
7. **`AuthContext.register` double-registers on post-signup sync failure & `checkAuth` lacks request cancellation** — `AuthContext.jsx:14-27`, `62-84`. If `supabase.auth.signUp()` succeeds and `checkAuth()` throws, the catch sends plaintext password to legacy `POST /auth/register`. Stale `GET /auth/me` can overwrite `user` after `SIGNED_OUT` or `login()`.
8. **`SettingsMainView` substring path matching breaks for workspace slugs containing `profile`, `members`, or `workspace`** — `SettingsMainView.jsx:29-33`. `getTabFromPath()` uses `.includes('/members')`, `.includes('/profile')`, `.includes('/workspace')`. Also `activeTabOverride` (`16-43`) duplicates router state.
9. **`GithubIntegrationsSettings` StrictMode double-fetch & fallback policy confusion across installations** — `GithubIntegrationsSettings.jsx:108`, `196-202`, `241-263`, `368-371`, `828`. `skipInitialLoadRef` flips to `false` on StrictMode's first mount causing duplicate `loadConfig()`. Disconnecting `installations[0]` silently swaps displayed policy to `installations[1]`.
10. **Unverified manual GitHub username linking in `UserProfileSettingsView`** — `UserProfileSettingsView.jsx:127-136`. Posts arbitrary string to `POST /integrations/github/profile` without OAuth verification. Also `useEffect` (`74-80`) only depends on `[user?.id]`.
11. **`IssueActivityTimeline` races on issue switch, swallows errors silently, and can push `undefined` into state** — `IssueActivityTimeline.jsx:50-75`, `83-112`, `150-156`. No request-id cancellation or error UI on load/edit/delete. `handleCommentAdded` pushes unchecked `newComment`.
12. **`AppShell` crashes if `activeSection` prop is omitted & theme toggle never persists to server** — `AppShell.jsx:84-94`, `96`, `467`. Line `467` calls `activeSection.replace('-', ' ')` instead of `currentActiveSection`. Theme toggle only writes `localStorage`/DOM, never `updateProfile`. `applyTheme('system')` (`lib/utils.js:8-10`) hardcodes `'dark'`.
13. **Unescaped regex in `cleanPath` crashes `IssueBoardView` and `IssueListView` on special URL characters** — `IssueBoardView.jsx:23-25`, `IssueListView.jsx:46-48`. `new RegExp(\`/${issueIdentifier}$\`)` throws `SyntaxError` on `(`, `[`, etc.

## MEDIUM

14. **`WorkspaceApp` unread notification count leaks across workspace switches + other `App.jsx` bugs** — `App.jsx:455-466` (no reset/cancel), `480` (`key={inv.id}`), `153-163` (`401` on pending invites calls `logout()` even during refresh), `581-606` (literal `'/workspace/...'` fallback).
15. **`apiClient.js` mutates responses with circular `.data` self-reference, discards non-JSON errors, calls `getSession()` on every request** — `apiClient.js:33-42`, `55-68`, `72-101`.
16. **`WorkspaceSettingsView` slug-change redirect races with `WorkspaceRouteSync` & stale form inputs** — `WorkspaceSettingsView.jsx:23-28`, `40-51`.
17. **`TeamDetailView` wipes unsaved edits on `currentTeam` refresh & lacks cancellation in `loadMembers`** — `TeamDetailView.jsx:105-128`, `153-164`.
18. **`TeamCreateModal` does not reset state on close, lacks Escape key, overwrites 1–3 char custom keys** — `TeamCreateModal.jsx:12-42`.
19. **`TeamContext.createTeam` & `deleteTeam` lack null/workspace-switch guards** — `TeamContext.jsx:100-112`, `127-135`.
20. **`IssuesMainView` drops route scope on prev/next navigation, shows page count instead of total, double-fetches on filter change** — `IssuesMainView.jsx:127-205`, `283`, `597-605`.
21. **`IssueCreateModal` nests invalid HTML `<form>` inside `<form>`, re-binds `Cmd+Enter` every render, closes on Escape while submitting** — `IssueCreateModal.jsx:213-223`, `321-331`, `337`, `604`.
22. **`IssueDetailModal` label toggle has no rollback, clipboard copy lies on rejection, pending invites appear as assignees** — `IssueDetailModal.jsx:242-249`, `264-273`, `445-456`, `551-557`, `601-606` (also `IssueCreateModal.jsx:567-573`, `ProjectModal.jsx:280-284`).
23. **`ProjectDetailView` & `ProjectModal` missing cancellation, `Invalid Date` crash, response-shape mismatch, unclamped progress bar** — `ProjectDetailView.jsx:64-92`, `127-139`; `ProjectModal.jsx:39-41`, `111`, `117-122`; `ProjectListView.jsx:239`.
24. **`LabelManagerModal` & `LabelSelector` crash risk on `res.label`, silent errors, missing Escape handling** — `LabelManagerModal.jsx:49-53`, `68-70`, `77-99`; `LabelSelector.jsx:47-63`.
25. **`SavedViewSelector` leaks views across workspace switches and swallows errors** — `SavedViewSelector.jsx:21-33`, `88-98`.
26. **`NotificationInboxModal` scrapes issue IDs via regex from title, swallows all errors, lacks Escape key** — `NotificationInboxModal.jsx:63-71`, `88-143`.
27. **`CommandMenuOverlay` swallows search errors and leaves `selectedIndex` out of bounds** — `CommandMenuOverlay.jsx:49`, `88-99`, `194-200`.
28. **`ApiKeysSettingsView` sends `expiresInDays: 0` for "Never expires", uses `window.confirm`/`alert`, lacks dialog a11y, hardcodes `localhost:5000`** — `ApiKeysSettingsView.jsx:64-68`, `82-92`, `95-99`, `400`.
29. **`WorkspaceCreateModal` spinner stuck when invite input shortened + no Escape key** — `WorkspaceCreateModal.jsx:50-85`, `140`.
30. **`RichDocumentEditor` null-ref / browser-compat issues** — `RichDocumentEditor.jsx:115-120`, `127`, `142`.
31. **`LoginView` / `RegisterView` snap back cleared invite email & leave `oauthLoading` stuck on bfcache back-navigation** — `LoginView.jsx:20-24`, `71-78`; `RegisterView.jsx:15-19`, `42-49`.
32. **`WorkspaceRouteSync` renders blank `null` during workspace switch & leaves stale `currentTeam` on unknown `:teamKey`** — `WorkspaceRouteSync.jsx:39-44`, `57`.
33. **Uncleaned `setTimeout` calls & unprotected rapid role changes in `WorkspaceMembersView`** — `WorkspaceMembersView.jsx:104`, `127`, `158`, `184`, `343`.
34. **Keyboard accessibility gaps on interactive non-button elements** — `AppShell.jsx:390-401`, `kanban.jsx`, `list.jsx`, `IssueBoardView.jsx:88`, `IssueListView.jsx:153`.

## LOW

35. **`vite.config.js:24` `manualChunks` references `@tiptap/core`, which is not a direct dependency**.
36. **`LabelBadge.jsx:15` hardcodes `color: '#E6E8EB'`** (poor contrast on light theme).
37. **Code duplication:** `formatTimestamp` (3 files), `PRESET_COLORS` (2 files), identical `claudeConfig`/`cursorConfig` in `ApiKeysSettingsView.jsx:101-131`.
38. **Missing tests on critical paths:** `AuthContext`, `TeamContext`, `WorkspaceRouteSync`, `WorkspaceSettingsView`, `WorkspaceOnboarding`, `WorkspaceOverviewView`, `ApiKeysSettingsView`, `IssueBoardView`, `IssueListView`, `SavedViewSelector`, `IssueActivityTimeline`, `LabelManagerModal`, `LabelSelector`, `ProjectModal`, `lib/inviteUtils`, `lib/utils`.
