# Orbital — Database Schema

**Version:** 2.1 (detailed, migration- & service-verified)  
**Database:** PostgreSQL 15+ (hosted on Supabase)  
**ORM:** Prisma (`@prisma/client` `^6.19.3`)  
**Source of truth:** [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma) & [`apps/api/prisma/migrations/`](../apps/api/prisma/migrations/)  
**Related docs:** [TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md) · [DEPLOYMENT.md](./DEPLOYMENT.md)

---

## 1. Overview & Modeling Principles

Orbital uses **23 PostgreSQL tables** (22 Prisma models plus the implicit `_IssueLabels` join table) and **6 PostgreSQL enums**.

1. **Multi-tenant workspace isolation:** Every workspace-owned record carries `workspace_id` (or belongs to a parent with `workspace_id`). Cross-workspace references are rejected in backend services.
2. **Row-level security (RLS) on all 23 tables:** Every table has `ENABLE ROW LEVEL SECURITY` with **zero policies**. Clients never query PostgreSQL directly; only `apps/api` connects as the table owner (`postgres` on Supabase).
3. **UUID primary keys:** Models use `gen_random_uuid()` (`UUID`) except `sessions.sid` (`TEXT`), `github_comment_receipts` (composite PK), `github_outbound_writes` (composite PK), and `_IssueLabels` (composite PK).
4. **Naming conventions:** Prisma `camelCase` fields map to PostgreSQL `snake_case` columns via `@map` / `@@map`. Prisma-managed `@updatedAt` columns are `TIMESTAMP(3) NOT NULL` with no DB-level `DEFAULT`.
5. **Immutable issue numbering:** Teams maintain an atomic `issue_counter`; issues store unique `(team_id, sequence_number)` and `(workspace_id, identifier)`.
6. **Zero schema-vs-migration drift:** Final migrated SQL matches `schema.prisma` for all columns, types, defaults, nullability, and FK actions.

---

## 2. Enums

| Enum | Ordered Values | Notes |
| --- | --- | --- |
| `WorkspaceRole` | `owner`, `admin`, `member` | Workspace RBAC |
| `TeamRole` | `admin`, `lead`, `member` | Team-level role |
| `StatusCategory` | `backlog`, `unstarted`, `started`, `completed`, `canceled` | Workflow grouping for `team_statuses` |
| `IssuePriority` | `none`, `low`, `medium`, `high`, `urgent` | Reordered in `review_fixes` so PostgreSQL sorts least → most urgent |
| `ProjectStatus` | `planned`, `in_progress`, `completed`, `canceled` | Project lifecycle |
| `InvitationStatus` | `pending`, `accepted`, `declined` | Email invitation lifecycle |

---

## 3. Entity-Relationship Diagram

```mermaid
erDiagram
  User ||--o{ WorkspaceMembership : has
  Workspace ||--o{ WorkspaceMembership : has
  Workspace ||--o{ WorkspaceInvitation : sends
  Workspace ||--o{ InviteLink : exposes
  Project ||--o| InviteLink : scopes
  Workspace ||--o{ Team : contains
  Team ||--o{ TeamMembership : has
  User ||--o{ TeamMembership : joins
  Team ||--o{ TeamStatus : defines
  Workspace ||--o{ Project : contains
  Team ||--o{ Project : owns
  Workspace ||--o{ Issue : contains
  Team ||--o{ Issue : numbers
  TeamStatus ||--o{ Issue : categorizes
  Project ||--o{ Issue : groups
  Issue ||--o{ Comment : has
  Issue ||--o{ Activity : records
  Issue }o--o{ Label : tagged_via__IssueLabels
  Workspace ||--o{ Notification : scopes
  User ||--o{ Notification : receives
  User ||--o{ PushToken : registers
  User ||--o{ ApiKey : owns
  Workspace ||--o{ SavedView : stores
  Workspace ||--o{ GithubInstallation : connects
  Issue ||--o{ IssueLink : links
  IssueLink ||--o{ GithubCommentReceipt : tracks
  Comment ||--o{ GithubCommentReceipt : mirrors
  IssueLink ||--o{ GithubOutboundWrite : fingerprints
```

---

## 4. Tables Reference (All 23 Tables — RLS Enabled on Every Table)

### 4.1 Identity, Sessions & API Keys

| Table | Key Columns & Types | Unique / Indexes | Notes & FKs |
| --- | --- | --- | --- |
| `users` | `id UUID PK`, `email TEXT`, `name TEXT`, `avatar_url TEXT?`, `github_id TEXT?`, `github_username TEXT?`, `github_avatar TEXT?`, `preferences JSONB DEFAULT '{"theme":"dark"}'`, `created_at`, `updated_at` | UNIQUE `email`, `github_id`, `github_username` | Auth passwords/OAuth live in Supabase Auth, not `users`. |
| `sessions` | `sid TEXT PK`, `data JSONB`, `expires_at TIMESTAMP(3)` | INDEX `expires_at` | `express-session` store (`PrismaSessionStore`). |
| `api_keys` | `id UUID PK`, `user_id UUID`, `name TEXT`, `key_hash TEXT`, `key_prefix TEXT`, `last_used_at?`, `expires_at?`, `created_at`, `updated_at` | UNIQUE `key_hash`; INDEX `user_id` | FK `user_id → users(id) ON DELETE CASCADE`. |
| `push_tokens` | `id UUID PK`, `user_id UUID`, `token TEXT`, `platform TEXT`, `created_at`, `updated_at` | UNIQUE `token`; INDEX `user_id` | FK `user_id → users(id) ON DELETE CASCADE`. Added in `push_tokens` migration. |

### 4.2 Workspaces, Memberships & Invitations

| Table | Key Columns & Types | Unique / Indexes | Notes & FKs |
| --- | --- | --- | --- |
| `workspaces` | `id UUID PK`, `name TEXT`, `slug TEXT`, `created_by_id UUID`, `created_at`, `updated_at` | UNIQUE `slug` | FK `created_by_id → users(id) ON DELETE CASCADE`. |
| `workspace_memberships` | `id UUID PK`, `workspace_id UUID`, `user_id UUID`, `role WorkspaceRole DEFAULT 'member'`, `created_at`, `updated_at` | UNIQUE `(workspace_id, user_id)`; INDEX `user_id` | FKs cascade from `workspaces` & `users`. |
| `workspace_invitations` | `id UUID PK`, `workspace_id UUID`, `email TEXT`, `role WorkspaceRole DEFAULT 'member'`, `token TEXT` (Prisma: `tokenHash`), `inviter_id UUID`, `status InvitationStatus DEFAULT 'pending'`, `expires_at`, `created_at`, `updated_at` | UNIQUE `token`; **SQL partial unique** `(workspace_id, lower(btrim(email))) WHERE status = 'pending'`; INDEX `(workspace_id, email)`, `email` | FKs cascade from `workspaces` & `users`. |
| `invite_links` | `id UUID PK`, `workspace_id UUID`, `project_id UUID?`, `token TEXT`, `created_by_id UUID?`, `created_at` | UNIQUE `token`, `project_id`; **SQL partial unique** `(workspace_id) WHERE project_id IS NULL`; INDEX `workspace_id` | `project_id` cascades from `projects`; `created_by_id` `SetNull`. Added in `invite_links` migration. |

### 4.3 Teams, Projects, Issues & Labels

| Table | Key Columns & Types | Unique / Indexes | Notes & FKs |
| --- | --- | --- | --- |
| `teams` | `id UUID PK`, `workspace_id UUID`, `name TEXT`, `key TEXT`, `description TEXT DEFAULT ''`, `issue_counter INT DEFAULT 0`, `created_by_id UUID`, `created_at`, `updated_at` | UNIQUE `(workspace_id, key)` | FKs cascade from `workspaces` & `users`. |
| `team_memberships` | `id UUID PK`, `team_id UUID`, `user_id UUID`, `role TeamRole DEFAULT 'member'`, `created_at`, `updated_at` | UNIQUE `(team_id, user_id)` | FKs cascade from `teams` & `users`. |
| `team_statuses` | `id UUID PK`, `team_id UUID`, `name TEXT`, `category StatusCategory DEFAULT 'unstarted'`, `position INT DEFAULT 0`, `created_at`, `updated_at` | UNIQUE `(team_id, name)` | FK cascades from `teams`. |
| `projects` | `id UUID PK`, `workspace_id UUID`, `team_id UUID?`, `name TEXT`, `description TEXT DEFAULT ''`, `status ProjectStatus DEFAULT 'planned'`, `target_date?`, `completed_at?`, `owner_id UUID?`, `created_by_id UUID`, `created_at`, `updated_at` | INDEX `(workspace_id, updated_at)` | `team_id` & `owner_id` `SetNull`; `workspace_id` & `created_by_id` `Cascade`. |
| `issues` | `id UUID PK`, `identifier TEXT`, `sequence_number INT`, `title TEXT`, `description TEXT DEFAULT ''`, `status_name TEXT`, `status_category StatusCategory DEFAULT 'unstarted'`, `status_id UUID?`, `priority IssuePriority DEFAULT 'none'`, `team_id UUID`, `workspace_id UUID`, `project_id UUID?`, `creator_id UUID`, `assignee_id UUID?`, `due_date?`, `completed_at?`, `created_at`, `updated_at` | UNIQUE `(team_id, sequence_number)`, `(workspace_id, identifier)`; INDEX `(workspace_id, team_id)`, `(workspace_id, updated_at)`, `project_id`, `status_id`, `assignee_id` | `status_id`, `project_id`, `assignee_id` `SetNull`; `team_id`, `workspace_id`, `creator_id` `Cascade`. |
| `labels` | `id UUID PK`, `workspace_id UUID`, `team_id UUID?`, `name TEXT`, `color TEXT DEFAULT '#6D5CE7'`, `created_at`, `updated_at` | UNIQUE `(workspace_id, team_id, name)`; **SQL partial unique** `(workspace_id, name) WHERE team_id IS NULL` | `team_id` intentionally has **no FK**; cleaned up manually on team delete. |
| `_IssueLabels` | `A UUID`, `B UUID` | PK `_IssueLabels_AB_pkey (A, B)`; INDEX `_IssueLabels_B_index (B)` | Implicit Prisma M:N join table: `A → issues(id) CASCADE`, `B → labels(id) CASCADE`. |

### 4.4 Collaboration, Views & Notifications

| Table | Key Columns & Types | Unique / Indexes | Notes & FKs |
| --- | --- | --- | --- |
| `comments` | `id UUID PK`, `issue_id UUID`, `user_id UUID`, `body TEXT`, `deleted_at?`, `created_at`, `updated_at` | INDEX `issue_id` | Soft delete sets `deleted_at`. FKs cascade from `issues` & `users`. |
| `activities` | `id UUID PK`, `issue_id UUID`, `user_id UUID`, `type TEXT`, `metadata JSONB DEFAULT '{}'`, `created_at` | INDEX `issue_id` | Append-only history. FKs cascade from `issues` & `users`. |
| `notifications` | `id UUID PK`, `workspace_id UUID`, `user_id UUID`, `type TEXT`, `title TEXT`, `message TEXT`, `resource_id TEXT?`, `read BOOLEAN DEFAULT false`, `created_at`, `updated_at` | INDEX `(user_id, workspace_id, read)` | `resource_id` is `TEXT` (no FK); resolved against `Issue`/`Comment`. |
| `saved_views` | `id UUID PK`, `workspace_id UUID`, `user_id UUID`, `name TEXT`, `scope TEXT DEFAULT 'issues'`, `filters JSONB DEFAULT '{}'`, `sort TEXT DEFAULT '-updatedAt'`, `visibility TEXT DEFAULT 'private'`, `created_at`, `updated_at` | INDEX `(workspace_id, user_id)` | FKs cascade from `workspaces` & `users`. |

### 4.5 GitHub Integration

| Table | Key Columns & Types | Unique / Indexes | Notes & FKs |
| --- | --- | --- | --- |
| `github_installations` | `id UUID PK`, `workspace_id UUID`, `connected_by_id UUID?`, `installation_id TEXT`, `account_login TEXT`, `owner_github_id TEXT?`, `owner_verified_at?`, `default_team_id UUID?`, `repo_mappings JSONB DEFAULT '{}'`, `settings JSONB`, `created_at`, `updated_at` | UNIQUE `(workspace_id, installation_id)`; INDEX `workspace_id`, `(workspace_id, connected_by_id)`, `installation_id` | `connected_by_id` & `default_team_id` intentionally have **no FKs**. |
| `issue_links` | `id UUID PK`, `workspace_id UUID`, `issue_id UUID`, `provider TEXT`, `type TEXT`, `external_id TEXT`, `repo_full_name TEXT`, `issue_number INT?`, `title TEXT`, `url TEXT`, `state TEXT`, `content_hash TEXT?`, `sync_error TEXT?`, `last_synced_at?`, `metadata JSONB DEFAULT '{}'`, `created_at`, `updated_at` | UNIQUE `(workspace_id, provider, type, external_id)`; INDEX `(workspace_id, issue_id)` | FKs cascade from `workspaces` & `issues`. |
| `github_comment_receipts` | `issue_link_id UUID`, `github_comment_id TEXT`, `comment_id UUID?` | PK `(issue_link_id, github_comment_id)`; INDEX `comment_id` | `issue_link_id` cascades; `comment_id` `SetNull`. |
| `github_outbound_writes` | `issue_link_id UUID`, `fingerprint TEXT`, `created_at` | PK `(issue_link_id, fingerprint)` | FK cascades from `issue_links`. 24h echo-detection fingerprints. |

---

## 5. SQL-Only Indexes & Migrations History

These constraints cannot be fully expressed in Prisma schema syntax and live directly in SQL migrations:

| Index / Change | Migration | Definition |
| --- | --- | --- |
| `workspace_invitations_pending_email_key` | `20261227000000_review_fixes` | `UNIQUE (workspace_id, lower(btrim(email))) WHERE status = 'pending'` |
| `labels_workspace_wide_name_key` | `20261227000000_review_fixes` | `UNIQUE (workspace_id, name) WHERE team_id IS NULL` (replaces dropped `labels_workspace_id_name_key`) |
| `invite_links_workspace_key` | `20261228000000_invite_links` | `UNIQUE (workspace_id) WHERE project_id IS NULL` |
| `IssuePriority` enum reorder | `20261227000000_review_fixes` | Recreated in least → most urgent order (`none`, `low`, `medium`, `high`, `urgent`) |
| RLS enablement | `review_fixes`, `invite_links`, `push_tokens` | `ENABLE ROW LEVEL SECURITY` on all 23 tables (0 policies) |

> **Note:** `schema.prisma` documents the SQL-only partial unique indexes on `labels` and `invite_links` in comments; `workspace_invitations_pending_email_key` is enforced in SQL migration only.

| Migration | Summary |
| --- | --- |
| `20261226000000_baseline` | Initial PostgreSQL schema baseline |
| `20261227000000_review_fixes` | Partial unique indexes (invitations, workspace-wide labels), SHA-256 invitation token hashing, `IssuePriority` reorder, `github_installations` owner verification columns & backfill, `github_comment_receipts.comment_id`, `github_outbound_writes`, `sessions`, RLS on 21 tables |
| `20261228000000_invite_links` | `invite_links` table, `invite_links_workspace_key`, RLS |
| `20261230113000_push_tokens` | `push_tokens` table, indexes, RLS |

---

## 6. JSON Column Shapes & Enum Conventions

### 6.1 `User.preferences`
Replaced wholesale on `PATCH /auth/me` (no deep merge). Default: `{"theme":"dark"}`.
- `theme`: `'dark' | 'light' | 'system' | 'sky-light' | 'sky-dark' | 'ink-light' | 'ink-dark' | 'sketch-lime' | 'sketch-citrus' | 'lagoon-dark' | 'comic' | 'retro'`.

### 6.2 `Activity.type` & `Activity.metadata`
Skipped when `!actorId`. Non-transactional errors are caught/logged; transactional errors rethrow.

| `type` | `metadata` shape |
| --- | --- |
| `'issue.created'` | `{ identifier, title, status, priority }` |
| `'issue.title_changed'` | `{ before, after }` |
| `'issue.description_changed'` | `{ before, after }` (truncated to 100 chars each) |
| `'issue.priority_changed'` | `{ before, after }` |
| `'issue.assignee_changed'` | `{ before, after }` (UUID or `null`) |
| `'issue.status_changed'` | `{ before, after }` (status name) |
| `'issue.labels_changed'` | `{ before, after }` (UUID arrays) |
| `'issue.project_changed'` | `{ before, after }` (UUID or `null`) |
| `'comment.created'` | `{ commentId, preview }` (`body.trim().slice(0, 80)`); soft-delete strips `preview` → `{ commentId }` |

### 6.3 `Notification.type` & `resource_id`
Unread duplicates are suppressed by `(workspaceId, userId, type, resourceId, read: false)`. Self-notifications are skipped.

| `type` | `resource_id` | Push-eligible? |
| --- | --- | --- |
| `'issue.assigned'` | `issue.id` (UUID string) | Yes |
| `'comment.created'` | `comment.id` (UUID string) | Yes |
| `'github.disconnected'` | `null` | No |

### 6.4 `SavedView` Fields
- `scope`: `'issues'` (default) \| `'projects'`
- `visibility`: `'private'` (default) \| `'workspace'`
- `filters`: map of `string (trimmed, max 200) | number | boolean | null`
  - `issues`: `status`, `statusCategory`, `priority`, `assigneeId`, `labelId`, `projectId`, `teamId`, `q`
  - `projects`: `status`, `teamId`, `ownerId`, `q`
- `sort` (default `'-updatedAt'`): `createdAt`, `-createdAt`, `updatedAt`, `-updatedAt`, `priority`, `-priority`, `title`, `-title`, `name`, `-name`

### 6.5 `GithubInstallation.repo_mappings` & `settings`
- `repo_mappings`: keyed by `repoFullName` (min 3 chars) → `{ teamId: UUID, syncMode: 'two_way' | 'inbound' | 'off', statusLabels: boolean }`.
- `settings` (default `{"publishPermission":"admins","publishDefault":"opt_in","deleteBehavior":"unlink"}`):
  - `publishPermission`: `'admins'` \| `'all_members'`
  - `publishDefault`: `'opt_in'` \| `'opt_out'`
  - `deleteBehavior`: `'unlink'` \| `'close_not_planned'`
- Owner verification windows: `RECHECK_AFTER = 24h`, `PAUSE_AFTER = 7d`, `RETRY_AFTER = 10m`.

### 6.6 `IssueLink` Fields
- `provider`: `'github'` · `type`: `'issue'`
- `state`: `'pending'` (pre-POST reservation, `externalId = "${repoFullName}#pending:${issue.id}"`, `PUSH_TIMEOUT = 2m`) → `'open'` \| `'closed'`
- `metadata`: `{ pushedBy, githubUpdatedAt, unmappedCreator, unmappedAssignee, syncedCommentIds? }` (`syncedCommentIds` is legacy read-only; new receipts live in `github_comment_receipts`).

---

## 7. Application-Enforced Integrity & Lifecycle Rules

- **Workspace owner protection (`workspace.service.js`):** Updating the role of or removing any `owner` membership is unconditionally forbidden (`403 FORBIDDEN`). Only an `owner` can transfer ownership, modify/remove `admin`s, or delete the workspace. Demoting to `member` or removing a member clears their `github_installations.connected_by_id` and unassigns their open issues/project ownership on lost teams (`releaseOpenWork`).
- **Team delete (`team.service.js`, `Serializable` tx):** Rejects deleting the last team (`409 LAST_TEAM`) or any team with open issues (`statusCategory` not in `completed`/`canceled`) or projects (`409 TEAM_NOT_EMPTY`). Manually deletes team-scoped `labels` and removes team references from `github_installations` (no FKs). Remaining closed/canceled issues cascade.
- **Team status edits (`team.service.js`):** Cannot delete a status still linked to issues (`409 STATUS_IN_USE`). Changing a status's category bulk-updates linked issues (`status_name`, `status_category`, `completed_at`) and triggers `syncStatusesToGithub`.
- **Project delete (`project.service.js`):** No issue-count guard; linked issues are unlinked (`onDelete: SetNull`) and project `invite_links` cascade.
- **Label delete (`label.service.js`):** Hard delete; `_IssueLabels` rows cascade.
- **Comment soft-delete (`comment.service.js`):** Sets `deleted_at`; masks returned `body` as `'[This comment has been deleted]'` (`isDeleted: true`); editing a deleted comment returns `400 COMMENT_DELETED`. Strips `preview` from the `comment.created` activity in the same transaction and syncs deletion to GitHub.
- **`Issue.completed_at` / `Project.completed_at`:** Set to `new Date()` when entering `completed` (preserved if already set), cleared to `null` when leaving `completed`. GitHub sync uses `closed_at` when available.
- **Invitations & Links:** `workspace_invitations` expire in **7 days** (32 random bytes hex stored as SHA-256 hash in `token`). `invite_links` have **no expiry** (raw 32-byte hex token, revoked only by reset/delete).
- **API keys (`apiKey.service.js`):** `orb_` + 24 random bytes (`base64url`, 32 chars), stored as SHA-256 hash in `key_hash`. `key_prefix` is `orb_<first4>...<last4>`. Optional `expiresInDays` (`1..3650`, `null` = never expires). Revocation hard-deletes the row.

---

## 8. Schema Change Policy

1. Edit [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma).
2. Add a migration under `apps/api/prisma/migrations/` (use raw SQL for partial unique indexes, enum reordering, or data backfills).
3. Include `ALTER TABLE "<new_table>" ENABLE ROW LEVEL SECURITY;` (no policies) in the migration.
4. Run `npm run build -w apps/api` (`prisma generate`) and update this document.
5. Add API tests covering new constraints and cross-workspace isolation before deploying.
