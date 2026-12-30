# Orbital Mobile App Plan (React Native + Expo)

> **Location:** `apps/mobile` inside the Orbital monorepo
> **Framework:** React Native + Expo (Expo Router, Client-Side Rendered)
> **Language:** JavaScript or TypeScript (both supported equally by Expo; JS matches `apps/web`, `apps/api`, `apps/mcp`, while TS catches API shape mismatches earlier)
> **Backend:** Existing `apps/api` REST API (`/api/v1`) + Supabase Auth
> **Updates:** EAS Build (initial native binary / APK) + EAS Update (OTA JS/UI updates without a new APK)

---

## 1. Goals & v1 Scope

Build a fast, quiet native mobile companion for Orbital covering the daily engineering workflows people actually do on a phone:

### In scope (v1)
1. **Authentication & session persistence**
   - Email/password sign-in, sign-up, and forgot-password via Supabase Auth.
   - Secure token persistence with `expo-secure-store` (never plain `AsyncStorage`).
   - Automatic session refresh and clean logout that wipes all cached state.
2. **Workspace switching & strict isolation**
   - Switch between any workspace the user belongs to.
   - Persist last active workspace ID locally, fall back to the first available workspace if removed.
   - Immediate state reset and stale-response cancellation on every workspace switch.
3. **Issues list (`My Issues` & `All Issues`)**
   - Paginated list with pull-to-refresh, search, status/priority/team filters, and monospace `[TEAM-123]` identifiers.
   - Quick swipe or inline actions for status change and opening issue detail.
4. **Issue detail & comments**
   - Edit title, description, status, priority, assignee, project, and labels.
   - Markdown description view/edit and **CRLF-safe** acceptance criteria checklist (`- [ ]` / `- [x]`).
   - Linked GitHub issue badge (`owner/repo#number`), sync status (`Synced` / error), `Push to GitHub`, and `Retry sync` (respecting workspace policy).
   - Full activity timeline + comment composer (create, edit, soft-delete with error rollback/feedback).
5. **Quick Create Issue**
   - Title, description, team selector (waits cleanly while teams load), status, priority, assignee, project, labels.
   - Optional **Publish to GitHub** toggle driven by `GET /workspaces/:workspaceId/integrations/github`.
6. **Notifications Inbox & Deep Linking**
   - Unread badge count, paginated notifications list, mark single read, mark all read.
   - Tap notification → open target issue directly.
   - Deep links (`orbital://issues/ORB-12?workspaceId=<uuid>`) open directly into Issue detail.
7. **Global Search (`Search` tab or header button)**
   - Search issues and projects inside the active workspace only.
8. **Profile & basic workspace info**
   - View/edit display name and theme (`Dark` / `Light` / `System` honoring OS color scheme).
   - View connected GitHub profile status.
   - Pending workspace invitations (accept / decline).
9. **Push notifications (Phase 3)**
   - Register Expo push token with the backend and alert on `issue.assigned` and `comment.created`.

### Out of scope for v1 (stay on web)
- Full workspace/member administration & role management
- GitHub App installation, OAuth account picker, and repo mapping setup
- API key & MCP configuration screens
- Drag-and-drop Kanban board
- Rich TipTap WYSIWYG toolbar (use clean markdown input/preview on mobile)

---

## 2. Architecture & Data Flow

```text
apps/mobile (Expo Router, CSR — runs on device)
  ├── Supabase Auth client (sessions stored in expo-secure-store)
  ├── API client ──► https://<your-api-host>/api/v1
  │                    (Authorization: Bearer <supabase_access_token>)
  ├── Expo Notifications ──► Expo Push Service (Phase 3)
  └── EAS Update ──► Over-the-air JS/UI updates (no new APK for UI fixes)
```

### Rendering & update model
- **CSR (Client-Side Rendered):** The JS bundle executes directly on iOS/Android, renders native components, and fetches JSON from `/api/v1` — the exact same API contract as `apps/web`.
- **When you DON'T need a new APK:** UI, styling, copy, screen layouts, and JS bug fixes ship via `eas update`.
- **When you DO need a new APK / store build:** changing app icon/name/splash/permissions, adding/upgrading native `expo-*` packages, or upgrading the Expo SDK / React Native version.

### Code sharing strategy
- **Share plain JS logic** (when useful): status/priority constants, workflow category helpers, CRLF checklist parser, date formatters.
- **Do NOT share DOM/Tailwind components** (`apps/web` uses HTML + CSS; `apps/mobile` uses React Native primitives — optionally add NativeWind if you want Tailwind-like utility classes).

---

## 3. Design System Alignment (`AGENTS.md`)

Match Orbital's quiet, dark-first flight-deck aesthetic:

| Token | Value | Usage |
|---|---|---|
| `background` | `#101113` | App canvas |
| `surface` | `#17181B` | Cards, bottom sheets, tab bar |
| `surfaceHover` | `#222429` | Pressed rows, subtle elevation |
| `surfaceActive` | `#2A2C32` | Selected filter chips / tabs |
| `border` | `#2A2C32` | Hairline dividers |
| `accent` | `#8B7CFF` | Focused inputs, primary action button, active indicator |
| `success` | `#3FB950` | Completed status, synced badge |
| `warning` | `#F0883E` | Pending/warning states |
| `danger` | `#F85149` | Errors, destructive actions |

Rules:
- Strict 4px spacing grid (`4`, `8`, `12`, `16`, `24`, `32`).
- Sentence case everywhere; zero exclamation marks; zero gradients/glows/emojis.
- `lucide-react-native` icons (`14px`–`18px`).
- Monospace font + `tabular-nums` for issue IDs (`[TEAM-123]`), counts, and timestamps.
- Minimum `44x44` touch targets for all mobile buttons and list actions.

---

## 4. Monorepo & Folder Structure

```text
apps/mobile/
├── app.json                      # name, slug, scheme ("orbital"), icons, splash, dark UI
├── eas.json                      # development, preview (Android APK), production profiles
├── package.json
├── .env                          # local EXPO_PUBLIC_* variables (gitignored)
├── assets/                       # icon.png, adaptive-icon.png, splash.png
└── src/
    ├── app/                      # Expo Router file-based routes
    │   ├── _layout.jsx           # Root providers: SafeArea, Auth, Workspace, Toast
    │   ├── login.jsx             # Sign-in + forgot password
    │   ├── register.jsx          # Account creation
    │   ├── (tabs)/
    │   │   ├── _layout.jsx       # Bottom tabs: Issues, Inbox, Search, Settings
    │   │   ├── index.jsx         # My Issues / All Issues toggle + filters + FAB (+)
    │   │   ├── inbox.jsx         # Notifications list + mark all read
    │   │   ├── search.jsx        # Workspace issue & project search
    │   │   └── settings.jsx      # Workspace switcher, pending invites, profile, logout
    │   └── issues/
    │       ├── new.jsx           # Quick Create Issue modal screen
    │       └── [id].jsx          # Issue detail, criteria, GitHub badge, comments
    ├── context/
    │   ├── AuthContext.jsx       # Session lifecycle + stale request guard
    │   └── WorkspaceContext.jsx  # Active workspace, teams, members, labels, projects
    ├── lib/
    │   ├── apiClient.js          # Fetch wrapper with Bearer token, timeout, error parsing
    │   ├── supabase.js           # Supabase client backed by expo-secure-store
    │   ├── theme.js              # Orbital color/spacing/typography tokens
    │   └── markdownChecklist.js  # CRLF-safe parse/toggle/add helpers
    └── components/
        ├── IssueRow.jsx          # Keycap ID, title, status pill, priority, assignee
        ├── StatusPill.jsx
        ├── PriorityBadge.jsx
        ├── CriteriaList.jsx      # Native acceptance criteria checklist
        ├── PickerSheet.jsx       # Bottom sheet selector (status/priority/team/assignee)
        └── EmptyState.jsx        # Calm empty/error state with retry action
```

---

## 5. Exact Backend API Contract (Already Available)

All protected requests send `Authorization: Bearer <supabase_access_token>` and `Content-Type: application/json`.

### Auth & Profile
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/auth/me` | Fetch current user profile |
| `PATCH` | `/api/v1/auth/me` | Update `name`, `avatarUrl`, `theme` |
| `POST` | `/api/v1/auth/logout` | Clear server session (optional with Bearer auth) |

### Workspaces & Invitations
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/workspaces` | List user's workspaces |
| `GET` | `/api/v1/workspaces/invitations/my-pending` | List pending invitations |
| `POST` | `/api/v1/workspaces/invitations/my-pending/:id/accept` | Accept invite |
| `POST` | `/api/v1/workspaces/invitations/my-pending/:id/decline` | Decline invite |
| `GET` | `/api/v1/workspaces/:workspaceId/teams` | List teams & workflow statuses |
| `GET` | `/api/v1/workspaces/:workspaceId/members` | List workspace members (filter out pending invites for assignee picker) |
| `GET` | `/api/v1/workspaces/:workspaceId/labels` | List workspace labels |
| `GET` | `/api/v1/workspaces/:workspaceId/projects` | List workspace projects |

### Issues, Comments & Search
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/workspaces/:workspaceId/issues` | List issues (`?page=&limit=&status=&priority=&assigneeId=&search=`) |
| `GET` | `/api/v1/teams/:teamId/issues` | List team issues |
| `POST` | `/api/v1/teams/:teamId/issues` | Create issue (supports `syncToGithub`, `githubRepo`) |
| `GET` | `/api/v1/issues/:issueId?workspaceId=:wsId` | Get issue detail by UUID or identifier (`ORB-12`) |
| `PATCH` | `/api/v1/issues/:issueId` | Update issue fields |
| `DELETE` | `/api/v1/issues/:issueId` | Delete issue |
| `GET` | `/api/v1/issues/:issueId/comments` | List comments *(response shape: `{ comments }`)* |
| `POST` | `/api/v1/issues/:issueId/comments` | Create comment *(response shape: `{ comment }`)* |
| `PATCH` | `/api/v1/comments/:commentId` | Edit comment |
| `DELETE` | `/api/v1/comments/:commentId` | Soft-delete comment |
| `GET` | `/api/v1/issues/:issueId/activities` | List activity timeline |
| `GET` | `/api/v1/workspaces/:workspaceId/search?q=` | Global search |

### Notifications
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/workspaces/:workspaceId/notifications` | Paginated notifications + `unreadCount` |
| `PATCH` | `/api/v1/notifications/:id/read` | Mark single read |
| `POST` | `/api/v1/workspaces/:workspaceId/notifications/mark-all-read` | Mark all read |

### GitHub Integration (Read/Publish from Mobile)
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/workspaces/:workspaceId/integrations/github` | Returns full config for Owner/Admin; sanitized `{ repoMappings, settings }` for Members when `publishPermission === 'all_members'` |
| `GET` | `/api/v1/issues/:issueId/links` | List GitHub links for an issue |
| `POST` | `/api/v1/issues/:issueId/links/github` | Push issue to GitHub |
| `POST` | `/api/v1/issues/:issueId/links/github/retry` | Retry failed GitHub link |

### Small Backend Addition Needed in Phase 3 (Push Notifications)
- Add a `push_tokens` table (or `PushToken` model in Prisma): `(id, userId, token unique, platform, createdAt, updatedAt)`.
- Add `POST /api/v1/notifications/push-token` and `DELETE /api/v1/notifications/push-token` (authenticated).
- Trigger Expo Push API asynchronously when creating `issue.assigned` or `comment.created` notifications (never fail the main API request if push delivery fails).

---

## 6. Environment Variables

In `apps/mobile/.env` (never commit secrets or service-role keys):

```env
EXPO_PUBLIC_API_URL=https://orbital-1-m5xm.onrender.com/api/v1
EXPO_PUBLIC_SUPABASE_URL=https://vwlkirdlezhanvvlwisq.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>
```

Local dev against your machine's API:
- Android emulator: `http://10.0.2.2:5000/api/v1`
- Physical phone on same Wi-Fi: `http://<your-lan-ip>:5000/api/v1`
- Add matching `EXPO_PUBLIC_API_URL` values to `eas.json` per profile (`development`, `preview`, `production`).

---

## 7. Detailed Implementation Phases

### Phase 1 — Scaffold, Auth & Design Tokens
- [ ] Run `npx create-expo-app@latest apps/mobile` and verify it boots in Expo Go on your phone.
- [ ] Install dependencies:
  - `expo-router`, `expo-secure-store`, `expo-constants`, `expo-linking`, `expo-status-bar`
  - `react-native-safe-area-context`, `react-native-screens`
  - `@supabase/supabase-js`, `react-native-url-polyfill`
  - `lucide-react-native`, `react-native-svg`
- [ ] Configure `app.json`: `scheme: "orbital"`, `userInterfaceStyle: "automatic"`, dark splash `#101113`, app icons, Android package ID (e.g. `com.orbital.app`).
- [ ] Create `src/lib/supabase.js` using a `SecureStore` storage adapter (`getItem`, `setItem`, `removeItem`).
- [ ] Create `src/lib/apiClient.js`:
  - Attaches `Authorization: Bearer <access_token>` from Supabase session.
  - Enforces a 15s `AbortController` timeout.
  - Cleanly handles non-JSON error responses (e.g. 502 HTML from proxy) and `204 No Content`.
  - Unwraps `json.data` safely **without** mutating circular `.data` self-references.
- [ ] Build `AuthContext.jsx` with a request-sequence guard so stale `GET /auth/me` responses cannot overwrite state after logout/login.
- [ ] Build `login.jsx`, `register.jsx`, and forgot-password flow.

**Exit criteria:** User can sign in, force-close the app, reopen it still logged in, and sign out with all state cleared.

### Phase 2 — Workspace Context & Core Issue Flows
- [ ] Build `WorkspaceContext.jsx`:
  - Loads workspaces on login; restores last active workspace from `SecureStore` (fallback to first workspace).
  - Resets `teams`, `members`, `labels`, `projects`, and increments a monotonic request ID (never reset to `0` on logout!) on every workspace change.
  - Exposes `teamsReady`, `fetchError`, and retry helpers.
- [ ] Build `index.jsx` (Issues tab):
  - Toggle: **My Issues** (`assigneeId = user.id`) vs **All Issues**.
  - Horizontal filter chips: Status, Priority, Team.
  - Pull-to-refresh + infinite scroll pagination (`page`, `limit = 25`).
  - Floating `+` button navigating to `/issues/new`.
- [ ] Build `issues/[id].jsx` (Issue detail):
  - Accepts UUID or identifier (`ORB-12`); always passes `?workspaceId=`.
  - Shows explicit `"Issue not found"` + back action on `404`, retry banner on network/5xx.
  - Bottom-sheet pickers for Status, Priority, Assignee (excluding pending invites with no `user.id`), Project, Labels.
  - Optimistic updates **with rollback + inline error** if `PATCH` fails.
  - CRLF-safe `CriteriaList` (`description.replace(/\r\n?/g, '\n')`) reading/toggling markdown checkboxes.
  - GitHub link card: shows `owner/repo#number`, `Synced` / `Sync error`, `Open on GitHub` (`Linking.openURL`), `Push to GitHub`, and `Retry sync`.
  - Comment list + composer (create, edit, soft-delete, with cancellation on issue change).
- [ ] Build `issues/new.jsx` (Quick Create Issue):
  - Keeps modal open and editable while teams load; disables submit until a valid team is selected.
  - Fetches `GET /workspaces/:workspaceId/integrations/github` and shows **Publish to GitHub** toggle + repo picker (sorted alphabetically) when `two_way` repos exist and the user has permission.
  - Handles `syncToGithub` errors clearly without silently creating duplicates.

**Exit criteria:** Full create → view → edit → comment → filter → workspace switch flow works end to end against the live API.

### Phase 3 — Inbox, Search, Settings, Deep Links & Push
- [ ] Build `inbox.jsx` (Notifications tab):
  - Shows unread count badge on tab icon.
  - Paginated list with pull-to-refresh, single mark-read, mark-all-read, and error feedback.
  - Tapping a notification opens the linked issue with the correct `workspaceId`.
- [ ] Build `search.jsx` (Search tab):
  - Debounced (`300ms`) call to `GET /workspaces/:workspaceId/search?q=`.
  - Displays matching issues and projects scoped to active workspace; distinguishes error vs empty results.
- [ ] Build `settings.jsx` (Settings tab):
  - Workspace switcher (with visual active marker).
  - Pending invitations section (accept/decline with inline error handling).
  - Display name & theme selector (`Dark` / `Light` / `System`).
  - GitHub profile link status (read-only indicator; full OAuth linking opens system browser if added later).
  - Sign out button.
- [ ] Wire deep links (`orbital://issues/ORB-12?workspaceId=<uuid>`) in Expo Router.
- [ ] Add `PushToken` Prisma model + `/api/v1/notifications/push-token` endpoints + Expo push sender.
- [ ] Request notification permission contextually (e.g. after first login, not on splash screen).

**Exit criteria:** Tapping a push notification or deep link opens the exact issue in the right workspace.

### Phase 4 — Builds, OTA Updates & Distribution
- [ ] Create `apps/mobile/eas.json`:
  ```json
  {
    "build": {
      "development": { "developmentClient": true, "distribution": "internal" },
      "preview": { "distribution": "internal", "android": { "buildType": "apk" } },
      "production": { "autoIncrement": true }
    }
  }
  ```
- [ ] Run `npx eas-cli@latest login` and `npx eas-cli@latest init` inside `apps/mobile`.
- [ ] Configure EAS Update (`npx eas-cli@latest update:configure`).
- [ ] Build first installable Android APK (no Android Studio needed):
  ```bash
  eas build -p android --profile preview
  ```
- [ ] Share the generated APK download link with testers.
- [ ] Ship future UI/JS fixes with zero APK reinstall:
  ```bash
  eas update --branch preview --message "Describe UI fix"
  ```

---

## 8. Key Guardrails (Lessons from Orbital Web Audits)

1. **Workspace isolation:** Always key issue/detail/inbox screens by `workspaceId`, clear state immediately when switching workspaces, and ignore stale async responses using monotonically increasing request IDs.
2. **Zero spurious `/repos` calls:** Never call `/integrations/github/repos` from mobile (mobile only uses `/integrations/github` for the sanitized publish picker).
3. **Handle mixed API response shapes:** Comments return `{ comments }` / `{ comment }`; labels return `{ labels }` / `{ label }`; projects/issues/workspaces use `{ data: ... }`. Handle each explicitly inside `apiClient`/feature modules.
4. **CRLF-safe markdown checklists:** Always normalize `\r\n` and `\r` to `\n` before splitting descriptions.
5. **Filter pending invites out of assignee pickers:** Only include members that have an active `user.id`.
6. **Never lose user drafts:** Clear form fields and close modals only *after* the API save succeeds.
7. **Always guard optional fields:** Use optional chaining for `workspace?.id`, `workspace?.slug`, `issue?.team`, and `link?.syncError`.
8. **Check `link.syncError`:** `POST /issues/:id/links/github` and `/retry` can return `201`/`200` with a `syncError` string on the link object — always surface it inline instead of pretending sync succeeded.
9. **Monorepo safety:** Keep `apps/mobile` isolated from Vite/Vitest configs and verify `npm test --workspaces` still passes after adding `apps/mobile`.

---

## 9. Testing & Release Checklist

### Automated checks
- Unit tests (`jest-expo` or `vitest`) for:
  - `markdownChecklist.js` (LF, CRLF, empty, toggle, add)
  - `apiClient.js` (Bearer header, timeout, non-JSON error, `204`)
  - Workspace switch race guard (late response ignored)
- Smoke check on `apps/web` + `apps/api` to verify adding `apps/mobile` did not break existing workspace builds/tests.

### Manual QA on a real Android device (APK)
- [ ] Cold start → sign in → force kill → reopen stays signed in.
- [ ] Logout → sign in as a different user → zero leaked workspace/issue data.
- [ ] Switch between two workspaces rapidly → zero flash of old data.
- [ ] Open issue with GitHub CRLF checklist → criteria appear immediately and toggle cleanly.
- [ ] Create issue with network disabled → shows error and keeps draft text.
- [ ] Member under `Admins only` policy does not see **Publish to GitHub**.
- [ ] Member under `All members` policy sees **Publish to GitHub** and can create a linked issue.
- [ ] Push notification tap opens the exact issue.
- [ ] Ship one tiny text change via `eas update` and confirm it appears on device without reinstalling the APK.
