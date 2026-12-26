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
  M --> N["Imported issues are visible in the workspace"]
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
| Read imported issues | According to workspace access | According to workspace access |

The API derives the owner from the signed-in user. A typed installation ID cannot create a connection. The same GitHub installation can still be connected independently in another workspace.

## Existing connections

Apply [the database migration](apps/api/prisma/sql/github-connection-ownership.sql) before deploying the API. Existing rows have no recorded owner. The first eligible admin who verifies that installation through GitHub claims it in that workspace. No owner is inferred from names, email addresses or workspace roles.

Removing or demoting an admin releases their connections in that workspace and preserves the mappings. Unclaimed connections pause automatic imports, updates and comments in both directions. To resume, an eligible workspace admin must select **Connect GitHub**, authorize the GitHub account and select the installation. The admin must own the personal GitHub account or administer the GitHub organization.

Removing a repository mapping stops automatic sync for that repository, including previously linked issues. Imported issues and existing issue links can reveal their source repository to workspace users who can read those issues.
