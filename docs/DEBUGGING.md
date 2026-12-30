# Debugging report: done

Branch `random`, based on `v3` at `1e4eacb`. Finished on 27 December 2026.

[CODE-REVIEW.md](CODE-REVIEW.md) lists every finding. [FIX-GUIDE.md](FIX-GUIDE.md) has the steps.

## Result

| Severity | Found | Fixed | Open |
| --- | --- | --- | --- |
| Critical | 5 | 5 | 0 |
| High | 12 | 12 | 0 |
| Medium | 24 | 24 | 0 |
| Low | 13 | 13 | 0 |
| Future risk | 8 | 8 | 0 |

The reported problems are fixed:

- **People seeing each other's GitHub projects.** Repository names, links and errors are visible only to the person who connected the account, unless they share them.
- **Team and role isolation.** Members see only their own teams, in the web app, the API, search, notifications and MCP.
- **Workspace isolation.** Identifiers shared by two workspaces are no longer guessed, and a project from another workspace is not displayed.
- **Roles.** Deleting work, changing labels and managing teams follow the person's role.
- **Lost GitHub rights.** Orbital asks GitHub once a day whether the person who connected an account still controls it. If not, the connection is released.

## Before you deploy

These matter as much as the code. [FIX-GUIDE.md](FIX-GUIDE.md) has the exact commands:

1. **Update the database.** The new API does not work without it. Make a backup first.
2. **Turn on "Confirm email" in Supabase.** Without it, someone can still register with an invited person's address.
3. **Remove people from teams they should not see.** The old code added everyone to every team, and those memberships still count.
4. **Set `WEB_ORIGIN` exactly.** Requests from any other address are refused.
5. **Set `GITHUB_APP_SLUG`** if you use GitHub. The API refuses to start without it.

## What people will notice

- Members no longer see other teams.
- New members join only the workspace's first team. Add them to others by hand.
- Members can delete only their own issues and projects.
- A team with open issues or any projects cannot be deleted.
- People who register must confirm their email before they can sign in.
- Repositories set to inbound-only no longer accept pushed issues.
- API clients can receive 409 `AMBIGUOUS_IDENTIFIER`. They should send `workspaceId`.
- People signed in with a cookie sign in once more after the update.
- Admins who already connected GitHub must connect it again within seven days. The settings page tells them. After that, their sync pauses.
- An invitation link is shown only when it is created or resent. Resending makes a new link and stops the old one.
- The last team in a workspace cannot be deleted.
- Two teams can use the same label name.
- If two workspaces share a repository, a change in one now reaches the other.
- Editing or deleting a comment in Orbital also changes its copy on GitHub.

## What was tested

| Check | Result |
| --- | --- |
| API tests, on a real PostgreSQL database | 272 passed |
| Web tests | 207 passed |
| MCP tests | 9 passed |
| Production build | Passed |
| Lint | 0 errors, 10 warnings that were there before |
| Database update, on an empty database and on one with old data | Passed. Old invitation links still work |
| Row level security | On for every table. The API works normally with it |

The app was also opened in Chrome:

- As the owner and as a member of one team. The member saw nothing from the other team in the issue list, projects or by direct link. The linked issue showed "Private repository", and the management buttons were hidden.
- With GitHub unreachable. Creating an issue saved it and warned that it was not sent.
- With the server unreachable during sign-out. The sign-in page offered to finish signing out, and that ended the session.

## What was not tested

- **Real GitHub.** Its API was simulated in the tests. Connect a test repository and try one push, one comment and one webhook.
- **Real Supabase.** Email confirmation was simulated. Register one new account after deploying.
- **The live database.** No production data was read or changed.
- **Large workspaces.** No load test was run.

## Known limits

- Comments posted before this update have no recorded GitHub copy, so editing them changes only Orbital.
- Editing or deleting a comment **on GitHub** does not change it in Orbital.
- A repository moved to another GitHub account must be mapped again.
- Someone who loses GitHub admin rights can keep access for up to a day, until the next check.
