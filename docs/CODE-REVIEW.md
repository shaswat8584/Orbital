# Code review: everything that is wrong

Reviewed: branch `v3` at commit `1e4eacb`. Line numbers refer to that commit.

Three reviewers went through it. They were asked to be harsh about the code, and they were.

- **Reviewer 1**: roles, teams and workspace isolation
- **Reviewer 2**: GitHub integration, sync and MCP
- **Reviewer 3**: web app

Status: **Fixed** means fixed on branch `random`. Every finding is fixed. [FIX-GUIDE.md](FIX-GUIDE.md) has the steps, and [DEBUGGING.md](DEBUGGING.md) lists what was tested.

## Verdict

> **Reviewer 1:** You built teams, gave them members, gave the members roles, and then never asked whether the person opening an issue was in the team. Teams were a coloured label with a member list attached.

> **Reviewer 2:** The connection settings are properly separated between admins. Then every issue printed the private repository name, its URL and the raw GitHub error to the whole workspace. You locked the door and wrote the key code on it.

> **Reviewer 3:** The web app shows "Delete team" to everyone and lets the server say no. When sign-up fails, it tries a second sign-up route that skips email verification. That is not a fallback. That is a hole.

What is good: workspaces were already separated from each other in nearly every query, input is validated with zod, webhook signatures are checked, and there was a real test suite to build on.

## Critical

| ID | Problem | Where | Status |
| --- | --- | --- | --- |
| C1 | **Anyone could take an invited person's place.** Public registration marked every email as verified without checking it, and invitations are matched by email. The web app also used this route whenever normal sign-up returned an error. | `auth.service.js:25`, `AuthContext.jsx:81,90` | Fixed |
| C2 | **Team membership was never enforced.** `requireTeamAccess` looked up the membership and then let the person through without one. Any workspace member could read and change every team's issues. | `middleware/auth.js:236` | Fixed |
| C3 | **Issues, comments, activity and links ignored teams** when opened directly by ID or identifier. | `middleware/auth.js:270` | Fixed |
| C4 | **Private repository names, URLs and GitHub errors were shown to everyone** who could open a linked issue. This is the "people see each other's GitHub projects" problem. | `github.service.js:372`, `issue.service.js:208,448` | Fixed |
| C5 | **Row level security was off on every table.** Supabase recommends it for every table. Found in the second pass. The live project was not checked. | `schema.prisma`, every table | Fixed |

## High

| ID | Problem | Where | Status |
| --- | --- | --- | --- |
| H1 | Issue lists, projects, labels, search and notifications returned data from every team in the workspace. | `issue.service.js:448`, `project.service.js:140`, `label.service.js:48`, `search.service.js:4`, `notification.service.js:53` | Fixed |
| H2 | MCP tools had the same gaps through a separate code path, so an API key bypassed any fix made only in the REST routes. | `serviceAdapter.js:119-242` | Fixed |
| H3 | Any member could delete any issue or project. | `issue.service.js:422`, `project.service.js:356` | Fixed |
| H4 | Accepting an invitation added the person to **every** team. Even with working team checks, nobody would have been kept out. | `workspace.service.js:389` | Fixed |
| H5 | Another website could submit forms as a signed-in user (CSRF). In production the cookie is sent across sites and form bodies are accepted. | `app.js:56,68` | Fixed |
| H6 | The same identifier (`ENG-1`) in two workspaces was resolved by picking one. A delete could hit the wrong workspace. | `middleware/auth.js:315` | Fixed |
| H7 | A request with an invalid token fell back to the cookie and could run as a different person. | `middleware/auth.js:89` | Fixed |
| H8 | GitHub webhooks reset the workflow. Editing a title on GitHub moved an "In review" issue back to the first "started" status. | `github.service.js:1107` | Fixed |
| H9 | All webhooks shared one rate limit, so a busy repository could cause other workspaces to lose updates. | `github.routes.js:30` | Fixed |
| H10 | Issues could be pushed to a repository set to inbound-only or off. | `github.service.js:394` | Fixed |
| H11 | Issues and projects could be assigned to people who cannot open them. | `issue.service.js:31,243`, `project.service.js:43,241` | Fixed |
| H12 | **A GitHub admin's status is checked once, when connecting.** Someone who later loses admin rights on GitHub keeps the connection. | `github.client.js`, organization membership check | Fixed |

## Medium

| ID | Problem | Where | Status |
| --- | --- | --- | --- |
| M1 | Workspace admins could edit and delete other people's private saved views. | `view.service.js:82,139` | Fixed |
| M2 | Any member could rename or delete shared labels and other teams' labels. | `label.service.js:63,96` | Fixed |
| M3 | Deleting a team removed its issues without warning. Its projects lost their team, which made them visible to the whole workspace. | `team.service.js:370` | Fixed |
| M4 | People removed from a team or workspace stayed assigned to its open work. | `team.service.js:256`, `workspace.service.js:592` | Fixed |
| M5 | Deleting a comment left the start of its text in the activity log. | `comment.service.js:45,159` | Fixed |
| M6 | GitHub error codes were passed on as Orbital's own. A GitHub 401 looked like an Orbital sign-out. | `github.client.js:73` | Fixed |
| M7 | Issues created through **any** GitHub App were treated as Orbital's own echo, so later human edits to them were ignored. | `github.utils.js:81` | Fixed |
| M8 | The "all members can publish" setting did not include other admins. | `github.service.js:184,394` | Fixed |
| M9 | Repository names were compared with exact capitals. GitHub ignores capitals. | `github.service.js:38` | Fixed |
| M10 | The MCP client returned `{ issue: … }` where the tools expected the issue itself, so replies showed `undefined`. | `apps/mcp/src/client.js:104-162` | Fixed |
| M11 | Team settings, member management and delete buttons were shown to people who cannot use them. | `TeamDetailView.jsx:466,513,653,674` | Fixed |
| M12 | A project from another workspace could be displayed inside the current one. | `ProjectDetailView.jsx:154` | Fixed |
| M13 | Any failed profile request, including a dropped connection, signed the user out. | `AuthContext.jsx:26` | Fixed |
| M14 | Assignee and owner lists included pending invitees and people without team access. | `IssueDetailModal.jsx:591`, `IssueCreateModal.jsx:616`, `ProjectModal.jsx:291` | Fixed |
| M15 | "Never expires" sent `0`, which the API rejects. | `ApiKeysSettingsView.jsx:67` | Fixed |
| M16 | The "Create new issue" command did nothing on pages without an issue list. | `App.jsx:463` | Fixed |
| M17 | The theme button saved to a place nothing reads, so the theme reverted. | `AppShell.jsx:94` | Fixed |
| M18 | Role changes only appeared after a full reload. | `WorkspaceContext.jsx`, `WorkspaceMembersView.jsx:98` | Fixed |
| M19 | Changing the team while creating an issue kept labels from the old team. | `IssueCreateModal.jsx:494` | Fixed |
| M20 | Sessions are kept in memory. A restart signs people out, and a second server would not share sessions. | `app.js:73` | Fixed |
| M21 | Two people pushing the same issue at once can create two GitHub issues. | `github.service.js:394` | Fixed |
| M22 | If two workspaces share a repository, a change made by one through Orbital is ignored by the other. | `github.utils.js:64` | Fixed |
| M23 | Without `GITHUB_APP_SLUG`, Orbital cannot recognise its own changes coming back. The setting is optional. | `config/env.js` | Fixed |
| M24 | If pushing a new issue to GitHub fails, the user is not told. | `issue.service.js` | Fixed |

## Low

| ID | Problem | Where | Status |
| --- | --- | --- | --- |
| L1 | Pending invitation tokens were kept in `localStorage`, where they outlive the session. | `App.jsx:106,112,135` | Fixed |
| L2 | Onboarding choices carried over to the next person signing in on the same browser. | `App.jsx` | Fixed |
| L3 | Delete was offered on other people's saved views. | `SavedViewSelector.jsx:166` | Fixed |
| L4 | Retrying one GitHub link replaced every GitHub link on screen. | `IssueDetailModal.jsx:321` | Fixed |
| L5 | A new issue appeared in a filtered list even when it did not match. | `IssueContext.jsx` | Fixed |
| L6 | A workspace address containing a word like "members" opened the wrong settings tab. | `SettingsMainView.jsx:27` | Fixed |
| L7 | Comment notifications found their issue by searching the title text. | `NotificationInboxModal.jsx:133` | Fixed |
| L8 | Lint failed on browser and Node globals, so nobody could use it as a check. | `eslint.config.js` | Fixed |
| L9 | Sign-out ignores a failed server request. The server session can remain. | `AuthContext.jsx:128` | Fixed |
| L10 | Sorting by priority uses `none, urgent, high, medium, low`, which puts "none" next to "urgent". | `schema.prisma`, `IssuePriority` | Fixed |
| L11 | The project list accepts a `sort` option and ignores it. | `project.controller.js:115` | Fixed |
| L12 | Label names are unique per workspace, so "name already exists" reveals that another team uses a name. | `schema.prisma:269` | Fixed |
| L13 | After an edit, an issue stays in a filtered list until the next refresh. | `IssueContext.jsx:164` | Fixed |

## Works today, will hurt later

All eight are fixed too.

| ID | Risk |
| --- | --- |
| F1 | Invitation tokens are stored as plain text (`schema.prisma:127`), and sending invitations has no rate limit. |
| F2 | GitHub sign-in state is signed but not tied to the browser that started it, and the picker token travels in the URL. |
| F3 | The GitHub callback address is built from the request's `Host` header (`github.controller.js:235,286`). Use a fixed setting. |
| F4 | People are matched to GitHub by username, not by numeric ID. Usernames can be renamed and reused. |
| F5 | Renaming a repository or GitHub account breaks its mapping. |
| F6 | Editing or deleting a comment is not copied to GitHub. Changing a status's category is not either. |
| F7 | The unique index for pending invitations exists only in a manual SQL file. A new database without that step lacks the protection. |
| F8 | Nothing stops an admin from deleting the last team in a workspace. |
