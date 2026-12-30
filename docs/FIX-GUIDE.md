# Fix guide: exact steps

Follow it from top to bottom. IDs match [CODE-REVIEW.md](CODE-REVIEW.md).

- **Part 1** gets the finished fixes running.
- **Part 2** explains the first round of fixes, so you can check them or redo them by hand.
- **Part 3** does the same for the second round.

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
npm run db:migrate --workspace=apps/api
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
3. `API_PUBLIC_URL` must be the API's public address, for example `https://api.example.com`. On Render you can leave it out, unless the API has its own domain. The GitHub App's callback URL must be this address followed by `/api/v1/integrations/github/callback`.

### Step 5. Check the GitHub App

Skip this if you do not use GitHub. In the GitHub App's settings, under **Permissions & events**:

1. Organization permission **Members**: read-only.
2. Subscribe to **Issues**, **Issue comment** and **Repository**.

### Step 6. Update the live database

**Make a backup first.** Use **Database > Backups** in the Supabase dashboard. If your plan has no backups, use the `pg_dump` command in [DEPLOYMENT.md](DEPLOYMENT.md#manual-backup-pg_dump).

Set `DATABASE_URL` and `DIRECT_URL` to the live database, in the same terminal. On Windows, use **Git Bash**, not PowerShell. Then run these from the repository folder, in this order. Stop at the first error.

1. Bring the database to the last version before this one:

   ```bash
   git show 1e4eacb:apps/api/prisma/schema.prisma > baseline.prisma
   npx --workspace=apps/api prisma db push --skip-generate --schema=../../baseline.prisma
   ```

   If it warns about losing data, answer **no** and ask for help.
2. Tell Prisma that this version is already there. Do this **once**, only for this existing database:

   ```bash
   npm run db:baseline --workspace=apps/api
   ```

3. Apply the update:

   ```bash
   npm run db:migrate --workspace=apps/api
   ```

4. Delete `baseline.prisma`.

For a **new, empty** database, run only number 3. From now on, never use `prisma db push` on the live database.

### Step 7. Deploy

If merging deploys automatically, finish step 6 **before** you merge. Otherwise deploy the API right after the database update, then the web app. Between the two, invitation links do not work.

### Step 8. Clean up team members

The old code added everyone to every team. The new code respects team membership, so **those people still have access until you remove them**.

1. Sign in as a workspace owner or admin.
2. Open each team, then **Team members**.
3. Remove everyone who should not see that team.

Removing someone also unassigns them from that team's open issues.

### Step 9. Try it yourself

1. Create a team called `Secret` and add an issue to it.
2. Sign in as a member who is not in `Secret`.
3. Check that the team, the issue, and a search for its title show nothing.
4. Paste the issue's link into the address bar. It must not open.
5. In the Supabase dashboard, open **Advisors > Security Advisor**. It must not list any table with row level security disabled.
6. As an admin, connect GitHub again in **Settings > Integrations**.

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

## Part 3: the second round

### C5. Turn on row level security

1. Every table has `ENABLE ROW LEVEL SECURITY` and no policies. Orbital's API connects as the owner of the tables, which is not restricted.
2. **Adding a table?** Add the same line to its migration. The test "has row level security on every table" fails if you forget.

### H12. Check GitHub admins again

1. `github.connection.js` has `isActiveConnection`. Everything that uses a connection calls it.
2. If the last check is over a day old, it asks GitHub whether the person still administers the organization.
3. No: the connection is released, the mappings stay, and the person gets a notification.
4. No answer: the connection keeps working for seven days, then pauses.

### M20. Keep sessions in the database

`database/sessionStore.js` stores them in the `sessions` table. Expired rows are removed every hour.

### M21. One push at a time

`pushIssueToGithub` saves the link **before** it calls GitHub. A second push gets 409 `GITHUB_PUSH_IN_PROGRESS`. If GitHub's reply is lost, the webhook fills in the issue number, so Retry does not create a second issue.

### M22. Share changes between workspaces

1. Before each write to GitHub, `github.echo.js` records a fingerprint of it.
2. When the webhook arrives, only the workspace with that fingerprint ignores it.
3. **Adding a new write to GitHub?** Call `recordOutboundWrite` before it.

### F1. Protect invitations

Only the SHA-256 hash of a token is stored. The token exists only in the link. Sending and opening invitations have rate limits.

### F2, F3. Protect the GitHub sign-in

1. The web app makes a random key for the browser tab. The server refuses to finish a connection without it.
2. The account list travels after the `#` in the address, so it does not reach server logs.
3. The callback address comes from `API_PUBLIC_URL`, not from the request.

### F7. Use migrations

1. The database is defined by `apps/api/prisma/migrations`.
2. To change it: edit `schema.prisma`, then run `npx prisma migrate dev` against a **test** database, and commit the new folder.

### The rest

| ID | File | Change |
| --- | --- | --- |
| M23 | `config/env.js` | Refuse to start with `GITHUB_APP_ID` but no `GITHUB_APP_SLUG` |
| M24 | `issue.service.js`, `IssueCreateModal.jsx` | Return `githubSyncFailed` and show a warning |
| L9 | `AuthContext.jsx`, `LoginView.jsx` | Offer to finish a sign-out that did not reach the server |
| L10 | `schema.prisma` | Order priorities `none, low, medium, high, urgent` |
| L11 | `project.service.js` | Use `sort` |
| L12 | `label.service.js` | Label names are unique per team, and among workspace-wide labels |
| L13 | `IssueContext.jsx` | Reload a filtered list after an edit |
| F4 | `github.service.js` | Match people by GitHub ID |
| F5 | `github.connection.js` | Follow renamed repositories and accounts |
| F6 | `github.service.js` | Copy comment edits, comment deletions and status category changes to GitHub |
| F8 | `team.service.js` | Refuse to delete the last team |

The tests are in `github-sharing.test.js` and `review-followups.test.js`.
