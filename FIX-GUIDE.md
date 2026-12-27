# Fix guide: exact steps

Follow it from top to bottom. IDs match [CODE-REVIEW.md](CODE-REVIEW.md).

- **Part 1** gets the finished fixes running.
- **Part 2** explains each finished fix, so you can check it or redo it by hand.
- **Part 3** is the work that is still open.

## The rules everything follows

| Person | Can see | Can delete |
| --- | --- | --- |
| Workspace owner or admin | Every team | Any issue or project |
| Team lead or team admin | Their own teams | Any issue or project in that team |
| Member | Their own teams | Only issues and projects they created |
| Not in the workspace | Nothing | Nothing |

- A project or label **without a team** is visible to the whole workspace.
- A private saved view belongs to its owner. Admins cannot open or change it.
- A GitHub repository name is visible to the person who connected it. Others see it only while that person allows all members to publish.

## Part 1: get it running

### Step 1. Get the code

```bash
git fetch origin
git checkout random
npm install
```

### Step 2. Check it

Set `DATABASE_URL` and `DIRECT_URL` to an **empty test database**. Never use the live one, because the tests write and delete data.

```bash
npx prisma db push --schema=apps/api/prisma/schema.prisma
npm test --workspace=apps/api
npm test --workspace=apps/web -- --run
npm test --workspace=apps/mcp
npm run build --workspace=apps/web
```

All of them must finish without a failure. If one fails, stop and read the first error.

### Step 3. Turn on email confirmation in Supabase

**Do not skip this.** Without it, fix C1 does not protect you.

1. Open the Supabase dashboard and select the project.
2. Go to **Authentication**, then the **Email** sign-in provider.
3. Turn on **Confirm email** and save.
4. Go to **Authentication > URL Configuration**. Check that **Site URL** is the address of the web app.

### Step 4. Check the API settings

1. `WEB_ORIGIN` must be exactly the web app's address, for example `https://app.example.com`. No slash at the end. Requests from any other address are now refused.
2. `GITHUB_APP_SLUG` must be set if you use GitHub.

### Step 5. Deploy

Deploy the API first, then the web app. There is **no database change** in this branch.

### Step 6. Clean up team members

The old code added everyone to every team. The new code respects team membership, so **those people still have access until you remove them**.

1. Sign in as a workspace owner or admin.
2. Open each team, then **Team members**.
3. Remove everyone who should not see that team.

Removing someone also unassigns them from that team's open issues.

### Step 7. Try it yourself

1. Create a team called `Secret` and add an issue to it.
2. Sign in as a member who is not in `Secret`.
3. Check that the team, the issue, and a search for its title show nothing.
4. Paste the issue's link into the address bar. It must not open.

## Part 2: what was fixed, and how

### C1. Stop accepting unverified emails

1. Open `apps/api/src/modules/auth/auth.service.js`.
2. In `registerUser`, replace `supabaseAdmin.auth.admin.createUser({ …, email_confirm: true })` with `supabaseAdmin.auth.signUp({ email, password, options: { data: { name } } })`.
3. Return `requiresEmailConfirmation: !data.session`. In `auth.controller.js`, create a session only when it is `false`.
4. Open `apps/web/src/features/auth/AuthContext.jsx`. In `register`, do not set the user when confirmation is required.
5. In `RegisterView.jsx`, show "Check your email".

Check: `apps/api/tests/register-verification.test.js` and `apps/web/src/features/auth/AuthContext.test.jsx`.

### C2, C3, H1, H2. Enforce teams everywhere

1. Use the shared helpers in `apps/api/src/access/teamAccess.js`. **Never write a new team check by hand.**
2. In `apps/api/src/middleware/auth.js`, `requireTeamAccess` returns 403 and `requireIssueAccess` returns 404 for people outside the team.
3. In every list query, call `getVisibleTeamIds({ workspaceId, userId })` and add the result to `where`:
   - `teamWhere(ids)` for issues, which always have a team
   - `optionalTeamWhere(ids)` for projects and labels, which may not
4. Do the same in `apps/api/src/modules/mcp/serviceAdapter.js`.

Check: `apps/api/tests/team-isolation.test.js`.

**Adding a new endpoint?** Add it to the "blocks every direct route into another team" test in that file.

### C4. Hide private repositories

1. Every response that contains GitHub links goes through `redactIssueLinks` or `redactLinksOnIssues` in `apps/api/src/modules/integrations/github/github.visibility.js`.
2. Someone without access gets `restricted: true` and no name, number, URL or error.
3. `IssueDetailModal.jsx` shows those as "Private repository".

### H3, M2. Limit who can delete

1. Call `assertCanDelete` before deleting an issue or project.
2. Call `assertCanManageLabel` before changing or deleting a label.
3. In the web app, use `canDeleteRecord` and `canManageTeam` from `apps/web/src/lib/access.js` to hide the buttons. The API check is the real protection.

### H4. Join one team, not all

In `acceptWorkspaceInvitation` in `workspace.service.js`, add the person only to the oldest team in the workspace.

### H5. Block other websites

In `app.js`, a request that changes data with a cookie must have an `Origin` that matches `WEB_ORIGIN`. Otherwise the API answers 403 `ORIGIN_NOT_ALLOWED`.

### H6, H7. Never guess

1. If an identifier matches issues in two workspaces the person can open, answer 409 `AMBIGUOUS_IDENTIFIER`. The caller adds `?workspaceId=`.
2. If a token was sent and it is invalid, answer 401. Do not try the cookie.

### H8. Stop webhooks from resetting statuses

In `handleWebhookForInstallation` in `github.service.js`, change the status only when the issue was closed or reopened, or a `status:` label was added or removed. Leave it alone if the category is already right.

### H9, H10, M6 to M9. GitHub behaviour

1. `github.routes.js`: no rate limit on `/webhook`. The signature check protects it.
2. `pushIssueToGithub`: answer 409 `GITHUB_SYNC_DISABLED` unless the mapping is `two_way`.
3. `github.client.js`: answer 502 when GitHub fails, and keep the original code in `githubStatus`.
4. `github.utils.js`: do not use `issue.performed_via_github_app` to detect an echo. It says who created the issue, not who changed it.
5. Look up repositories with `findMappingKey`, which ignores capitals.

### H11, M14. Assign only people who can open the work

1. API: call `assertAssignable` before saving an assignee or owner.
2. Web: build the list with `assignableMembers(members, teamId, currentUserId)`.

### M3, M4, M5. Clean up properly

1. `deleteTeam` refuses with 409 `TEAM_NOT_EMPTY` while there are open issues or any projects.
2. Removing a person unassigns their open issues and projects in that team.
3. Deleting a comment also removes its preview from the activity log.

### The rest

| ID | File | Change |
| --- | --- | --- |
| M1 | `view.service.js` | Only the owner can change a private view |
| M10 | `apps/mcp/src/client.js` | Return `res?.issue \|\| res` and `res?.project \|\| res` |
| M11 | `TeamDetailView.jsx` | Wrap management controls in `canManage` |
| M12 | `ProjectDetailView.jsx` | Compare `project.workspaceId` with the current workspace |
| M13 | `AuthContext.jsx` | Sign out only on status 401 |
| M15 | `ApiKeysSettingsView.jsx` | Leave out the expiry instead of sending `0` |
| M16 | `App.jsx` | Go to the issue list, then open the dialog |
| M17 | `AppShell.jsx` | Save the theme with `updateProfile` |
| M18 | `WorkspaceContext.jsx` | Reload workspaces when the tab becomes visible |
| M19 | `IssueCreateModal.jsx` | Drop labels and assignee the new team cannot use |

## Part 3: still to do

In order of importance. **The code here is a starting point and has not been run.** Do one item per pull request and write its test first.

### 1. H12: re-check GitHub admins

1. Decide how often to check. Once a day is reasonable.
2. In `schema.prisma`, add to `GithubInstallation`: `ownerVerifiedAt DateTime? @map("owner_verified_at")`.
3. Set it to the current time in `connectVerifiedInstallation`.
4. In `findSyncInstallation`, when it is older than your limit, ask GitHub whether the person is still an active admin of the organization. This may need the GitHub App's **Members: read** permission, which every organization must approve.
5. If not, set `connectedById` to `null`. Sync pauses and the mappings are kept.

Until then: when someone loses GitHub admin rights, disconnect their connection in Orbital.

### 2. M20: keep sessions in the database

1. Run `npm install connect-pg-simple --workspace=apps/api`.
2. Create its session table using the SQL file in that package.
3. In `app.js`, add a `store` to `sessionConfig` that uses `DATABASE_URL`.
4. Test: sign in, restart the API, reload. You must still be signed in.

### 3. M23: require the GitHub App name

In `apps/api/src/config/env.js`, refuse to start when `GITHUB_APP_ID` is set and `GITHUB_APP_SLUG` is empty. Copy the `.refine` check already used for `SESSION_SECRET`.

### 4. M21: one push at a time

1. In `pushIssueToGithub`, save the `IssueLink` as "pending" **before** calling GitHub.
2. Let the unique rule reject the second request, and answer 409.
3. If GitHub fails, keep the row with its error so Retry works.

### 5. M22: share changes between workspaces

`isBotEcho` ignores every change made by the Orbital app. Record which workspace made a change, and ignore it only for that one. `contentHash` on the link already helps to detect repeats.

### 6. M24: say when a push failed

Return the push error from `createIssue` as a warning, and show it in `IssueCreateModal.jsx`. The issue itself is saved, so do not show it as a failure.

### 7. F1: protect invitations

1. Store a SHA-256 hash of the token instead of the token. Hash the incoming token before looking it up.
2. The "copy invitation link" button can then work only right after creating or resending.
3. Add a rate limit to the invitation routes. Copy `authLimiter` from `auth.routes.js`.

### 8. Small ones

| ID | Do this |
| --- | --- |
| L9 | In `logout`, show an error and offer a retry when `/auth/logout` fails |
| L10 | Reorder `IssuePriority` to `none, low, medium, high, urgent`. This needs a database migration |
| L11 | Use `sort` in `listProjects`, or remove it from `project.validation.js` |
| L12 | Make label names unique per team instead of per workspace. This needs a migration |
| L13 | Refetch the list after an edit when a filter is active |
| F2 | Store a random value in a cookie when GitHub sign-in starts, and compare it on return |
| F3 | Add an `API_PUBLIC_URL` setting and use it for the callback address |
| F4 | Match people by `githubId` |
| F5 | Handle GitHub's `repository.renamed` and `installation_target.renamed` events |
| F6 | Copy comment edits and deletions to GitHub |
| F7 | Move the SQL files into Prisma migrations |
| F8 | In `deleteTeam`, refuse when it is the last team |
