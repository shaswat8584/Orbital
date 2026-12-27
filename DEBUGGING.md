# Debugging report: done

Branch `random`, based on `v3` at `1e4eacb`. Finished on 27 December 2026.

[CODE-REVIEW.md](CODE-REVIEW.md) lists every finding. [FIX-GUIDE.md](FIX-GUIDE.md) has the steps.

## Result

| Severity | Found | Fixed | Open |
| --- | --- | --- | --- |
| Critical | 4 | 4 | 0 |
| High | 12 | 11 | 1 |
| Medium | 24 | 19 | 5 |
| Low | 13 | 8 | 5 |
| Future risk | 8 | 0 | 8 |

The reported problems are fixed:

- **People seeing each other's GitHub projects.** Repository names, links and errors are visible only to the person who connected the account, unless they share them.
- **Team and role isolation.** Members see only their own teams, in the web app, the API, search, notifications and MCP.
- **Workspace isolation.** Identifiers shared by two workspaces are no longer guessed, and a project from another workspace is not displayed.
- **Roles.** Deleting work, changing labels and managing teams follow the person's role.

## Before you deploy

These matter as much as the code:

1. **Turn on "Confirm email" in Supabase.** Without it, someone can still register with an invited person's address.
2. **Remove people from teams they should not see.** The old code added everyone to every team, and those memberships still count.
3. **Set `WEB_ORIGIN` exactly.** Requests from any other address are refused.

There is no database change.

## What people will notice

- Members no longer see other teams.
- New members join only the workspace's first team. Add them to others by hand.
- Members can delete only their own issues and projects.
- A team with open issues or any projects cannot be deleted.
- People who register must confirm their email before they can sign in.
- Repositories set to inbound-only no longer accept pushed issues.
- API clients can receive 409 `AMBIGUOUS_IDENTIFIER`. They should send `workspaceId`.

## What was tested

| Check | Result |
| --- | --- |
| API tests, on a real PostgreSQL database | 251 passed |
| Web tests | 203 passed |
| MCP tests | 9 passed |
| Production build | Passed |
| Lint | 0 errors, 10 warnings that were there before |

The app was also opened in Chrome with two teams, as the owner and as a member of one team. The member saw nothing from the other team in the issue list, projects or by direct link. The linked issue showed "Private repository", and the management buttons were hidden.

## What was not tested

- **Real GitHub.** Its API was simulated in the tests. Connect a test repository and try one push and one webhook.
- **Real Supabase.** Email confirmation was simulated. Register one new account after deploying.
- **The live database.** No production data was read or changed.
- **Large workspaces.** No load test was run.

## Still open

The most important one is H12: a person who loses admin rights on GitHub keeps their Orbital connection. Until it is fixed, disconnect them by hand. Part 3 of the fix guide covers the rest in order.
