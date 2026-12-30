# GitHub connection flow

Each GitHub installation in a workspace has one connecting Orbital user. Two admins can connect different accounts in the same workspace. They see separate repository lists and mappings.

```mermaid
flowchart TD
  A["Workspace admin opens Integrations"] --> B{"GitHub App installed?"}
  B -- No --> C["Install the GitHub App and select repositories"]
  C --> D["Authorize with GitHub OAuth"]
  B -- Yes --> D
  D --> E["Verify OAuth state, workspace role and GitHub identity"]
  E --> F["Show personal account and organizations the user administers"]
  F --> G["Select a verified installation"]
  G --> H{"Installation owner in this workspace"}
  H -- "Another active admin" --> I["Reject connection without exposing repositories"]
  H -- "Unclaimed, inactive or same admin" --> J["Save verified owner and retain existing mappings"]
  J --> K["List repositories for this workspace and admin"]
  K --> L["Map a repository to a workspace team"]
  L --> M["Check ownership and mapping before import"]
  M --> N["Imported issues are visible to the mapped team"]
  J --> O{"Owner still an admin?"}
  O -- No --> P["Pause sync and preserve mappings"]
  P --> D
  O -- Yes --> Q{"Repository still mapped and enabled?"}
  Q -- No --> R["Stop sync for that repository"]
  Q -- Yes --> S["Sync according to the mapping"]
```

## Two admins in Pinout

| Action | Admin A | Admin B |
| --- | --- | --- |
| Browse available repositories | Account A only | Account B only |
| Change mappings, import or disconnect | Account A only | Account B only |
| Read imported issues | Yes, all teams | Yes, all teams |
| See repository names and links on issues | Account A, plus anything B shares | Account B, plus anything A shares |

The API derives the owner from the signed-in user. A typed installation ID cannot create a connection. The same GitHub installation can still be connected independently in another workspace.

## Existing connections

Connections made before owners were recorded have no owner. The first eligible admin who verifies that installation through GitHub claims it in that workspace. No owner is inferred from names, email addresses or workspace roles.

Removing or demoting an admin releases their connections in that workspace and preserves the mappings. Unclaimed connections pause automatic imports, updates and comments in both directions. To resume, an eligible workspace admin must select **Connect GitHub**, authorize the GitHub account and select the installation. The admin must own the personal GitHub account or administer the GitHub organization.

## Daily check

Orbital asks GitHub once a day, when a connection is used, whether the person who connected it still owns the account or administers the organization. This uses the organization permission **Members: read**.

| GitHub's answer | Result |
| --- | --- |
| Still an admin | The connection continues. A renamed account is updated |
| No longer an admin, or the account is gone | The connection is released, mappings are kept, and the person gets a notification |
| No answer | The connection continues for seven days after the last successful check, then pauses |

Connections made before this check existed also have seven days. Their owners see a notice in the settings and must connect again once.

Removing a repository mapping stops automatic sync for that repository, including previously linked issues. Imported issues stay in their team.

Renamed repositories and accounts are followed automatically. A repository transferred to another account must be mapped again.

## Two workspaces, one repository

Each workspace connects independently. A change that one workspace sends to GitHub reaches the other through the webhook, and never returns to the workspace that made it. The same applies to new issues and comments.

## Who sees what

- **Imported issues** belong to the mapped team. Members of that team, and workspace owners and admins, can read them.
- **Repository names, issue numbers, URLs and sync errors** are visible to the person who connected the account. Everyone else sees "Private repository".
- When that person sets publishing to **all members**, people who can open the issue also see the repository of mapped links. They can publish to it, but cannot change mappings, import or disconnect.
- Issues can be pushed only to repositories mapped with two-way sync.
- A change on GitHub moves an issue only when it is closed or reopened, or when a `status:` label changes.
