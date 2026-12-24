# Orbital — Database Schema

> **Status notice:** Orbital has migrated from MongoDB/Mongoose to **PostgreSQL + Prisma** (hosted on Supabase). Treat this document as historical design reference; the live source of truth is [`apps/api/prisma/schema.prisma`](./apps/api/prisma/schema.prisma).

**Version:** 1.0  
**Database:** MongoDB  
**ODM:** Mongoose  
**Language:** JavaScript only  
**Status:** Initial schema specification

## 1. Purpose

This document defines Orbital's initial MongoDB data model, collection responsibilities, relationships, indexes, validation rules, and data-integrity requirements.

The schema supports workspaces, teams, issues, projects, comments, labels, activity history, notifications, and saved views.

### Explicit exclusions

Do not add collections or fields for:

- Cycles or sprint planning
- AI functionality
- GitHub integrations or pull requests

## 2. Data-modeling principles

1. Every workspace-owned resource must be associated with a workspace, directly or through a validated parent relationship.
2. The backend is responsible for authorization and relationship validation.
3. Use MongoDB ObjectIds for internal references.
4. Use stable, human-readable identifiers for issues.
5. Embed small, bounded data that is usually read and updated with its parent; reference independently managed or potentially large data.
6. Add indexes for demonstrated query patterns and uniqueness constraints.
7. Avoid unbounded arrays, especially for comments, activities, and notifications.
8. Use timestamps consistently.
9. Do not treat Mongoose validation as a substitute for authorization or cross-document integrity checks.

## 3. Collections overview

| Collection        | Purpose                                                           |
| ----------------- | ----------------------------------------------------------------- |
| `users`           | User profiles and password hashes                                 |
| `sessions`        | Server-side authentication sessions, managed by the session store |
| `workspaces`      | Tenant/workspace records                                          |
| `memberships`     | User membership and role within a workspace                       |
| `teams`           | Teams and their issue-number counters/status configuration        |
| `teamMemberships` | Team-level membership                                             |
| `issues`          | Issues and their current state                                    |
| `projects`        | Project metadata and lifecycle                                    |
| `comments`        | Issue discussion                                                  |
| `labels`          | Workspace- or team-scoped labels                                  |
| `activities`      | Issue activity history                                            |
| `notifications`   | In-app notifications                                              |
| `savedViews`      | Saved filters and sorting configurations                          |

Use the configured session store for session persistence. Do not create a custom `sessions` model unless the selected session-store implementation specifically requires it.

## 4. Relationship overview

```text
User ──< Membership >── Workspace
Workspace ──< Team
Team ──< TeamMembership >── User
Team ──< Issue
Team ──< Project
Project ──< Issue (optional association)
Issue ──< Comment
Issue ──< Activity
Issue >──< Label
User ──< Notification
User ──< SavedView
```

A project belongs to one team in the initial version. An issue belongs to one team and may optionally belong to one project. If multi-team projects become a real requirement, revise this relationship deliberately.

## 5. Collection specifications

### 5.1 `users`

```js
{
  _id: ObjectId,
  name: String,
  email: String,
  passwordHash: String,
  avatarUrl: String, // optional
  preferences: {
    theme: String // "dark" | "light" | "system"
  },
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- Normalize email before storing.
- Enforce unique email addresses.
- Hash passwords using Argon2id or bcrypt with an appropriate work factor.
- Never return `passwordHash` in API responses.
- Validate `name` and `email` length and format.
- Do not store authentication secrets in profile fields.

**Indexes**

- Unique index on `{ email: 1 }`.

### 5.2 `workspaces`

```js
{
  _id: ObjectId,
  name: String,
  slug: String,
  createdBy: ObjectId, // ref: User
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- `createdBy` references an existing user.
- Slug format must be validated and normalized.
- Decide whether slugs are globally unique or unique per owner; use the corresponding index and keep the policy consistent.
- Workspace creation should also create the initial owner membership.

**Indexes**

- Unique index on `{ slug: 1 }` if globally unique.
- Otherwise, use a documented scoped uniqueness rule.

### 5.3 `memberships`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId, // ref: Workspace
  userId: ObjectId,      // ref: User
  role: String,          // "owner" | "admin" | "member"
  status: String,        // "invited" | "active" | "suspended"
  invitedBy: ObjectId,   // optional ref: User
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- A user may have only one membership record per workspace.
- Only authorized roles may invite, suspend, or remove members.
- Invitations must use random, expiring tokens. Store a token hash rather than a reusable plaintext token.
- Protect against removing or demoting the final workspace owner.
- Validate membership state before granting access.

**Indexes**

- Unique compound index `{ workspaceId: 1, userId: 1 }`.
- `{ userId: 1, status: 1 }` for listing a user's active workspaces.

### 5.4 `teams`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId, // ref: Workspace
  name: String,
  key: String,           // e.g. "ENG"
  description: String,
  issueCounter: Number,
  statuses: [
    {
      _id: ObjectId,
      name: String,
      category: String,  // "backlog" | "unstarted" | "started" |
                         // "completed" | "canceled"
      position: Number
    }
  ],
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- Team keys must be unique within a workspace.
- Team keys must match a documented format, for example uppercase letters and digits.
- `issueCounter` starts at zero and is incremented atomically.
- Each status must have a valid category and unique ordering position within the team.
- Do not allow a team to lose all usable statuses.
- Validate status changes against the team's configured statuses.

**Indexes**

- Unique compound index `{ workspaceId: 1, key: 1 }`.

**Issue numbering**

1. Atomically increment the team's `issueCounter`.
2. Use the returned sequence to create the issue identifier, such as `ENG-123`.
3. Persist the issue with the allocated sequence.
4. Use a transaction when the counter update and issue creation must be atomic together.
5. Sequence gaps are acceptable if a failure consumes a number; duplicate identifiers are not.

### 5.5 `teamMemberships`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId, // ref: Team
  userId: ObjectId, // ref: User
  role: String,     // e.g. "member" | "lead"
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- Team and user must belong to the same workspace through valid records.
- Team membership must not grant access to a workspace unless the user also has an active workspace membership.
- Decide whether issue assignment requires team membership. Enforce the policy consistently.

**Indexes**

- Unique compound index `{ teamId: 1, userId: 1 }`.
- `{ workspaceId: 1, userId: 1 }`.

### 5.6 `issues`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId,
  sequence: Number,
  identifier: String, // e.g. "ENG-123"

  title: String,
  description: String, // plain text or sanitized editor document

  status: String,
  statusCategory: String,
  priority: String,   // "urgent" | "high" | "medium" | "low" | "none"

  creatorId: ObjectId,
  assigneeId: ObjectId, // optional
  projectId: ObjectId,  // optional
  labelIds: [ObjectId],

  dueDate: Date,        // optional
  completedAt: Date,    // optional

  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- `workspaceId` must match the referenced team.
- `sequence` is a positive integer and is immutable after creation.
- `identifier` is generated by the backend and is immutable.
- Enforce allowed status and priority values.
- `status` must refer to a configured status for the issue's team. If statuses are stored as embedded team objects, validate the status and category against the team.
- `statusCategory` must match the configured category for the selected status.
- The assignee must be eligible for assignment according to workspace/team policy.
- If `projectId` is set, the project must belong to the same workspace and, in the initial model, the same team.
- Each label must be in a scope usable by the issue.
- Do not accept arbitrary `workspaceId`, `creatorId`, or `identifier` values from the client.
- Consider optimistic concurrency or version checks if concurrent edits become a problem.

**Indexes**

- Unique compound index `{ teamId: 1, sequence: 1 }`.
- Unique compound index `{ teamId: 1, identifier: 1 }`.
- `{ workspaceId: 1, teamId: 1, statusCategory: 1, updatedAt: -1 }`.
- `{ workspaceId: 1, assigneeId: 1, statusCategory: 1 }`.
- `{ workspaceId: 1, projectId: 1, statusCategory: 1 }`.
- `{ workspaceId: 1, priority: 1, updatedAt: -1 }`.
- `{ workspaceId: 1, createdAt: -1 }`.

Add or remove indexes based on measured query patterns. Review compound-index field order against actual queries.

### 5.7 `projects`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId,
  name: String,
  description: String,
  status: String, // "planned" | "in_progress" | "completed" | "canceled"
  ownerId: ObjectId, // optional ref: User
  createdBy: ObjectId,
  completedAt: Date, // optional
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- Team must belong to the same workspace.
- Owner must have appropriate access to the workspace and team.
- Project status must be from the supported set.
- In the initial version, a project belongs to one team.
- Progress is derived from associated issues; do not store a separate percentage unless there is a clear reason and a reliable consistency strategy.

**Indexes**

- `{ workspaceId: 1, teamId: 1, status: 1, updatedAt: -1 }`.
- `{ workspaceId: 1, ownerId: 1, status: 1 }`.

### 5.8 `comments`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  issueId: ObjectId,
  authorId: ObjectId,
  body: String,
  createdAt: Date,
  updatedAt: Date,
  deletedAt: Date // optional soft-delete timestamp
}
```

**Rules**

- Issue must exist in the same workspace.
- Author must be authorized to access and comment on the issue.
- Only the author or an authorized administrator may edit/delete a comment, according to product policy.
- Enforce body length limits.
- If rich text is supported, sanitize content before rendering.
- Soft-deleted comments must not expose their original body through ordinary APIs.

**Indexes**

- `{ issueId: 1, createdAt: 1 }`.
- `{ workspaceId: 1, authorId: 1, createdAt: -1 }` only if a supported query needs it.

### 5.9 `labels`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId, // optional; null means workspace-wide
  name: String,
  color: String,    // validated hex or approved token
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- Define whether a label is workspace-wide or team-specific.
- A non-null `teamId` must reference a team in the same workspace.
- Normalize names for duplicate detection.
- Validate color values rather than accepting arbitrary CSS.
- When a label is deleted, define whether associated issue references are removed, retained, or migrated.

**Indexes**

- `{ workspaceId: 1, name: 1 }`.
- Consider separate partial unique indexes for workspace-wide labels and team-specific labels if enforcing scoped uniqueness at the database level.

### 5.10 `activities`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  issueId: ObjectId,
  actorId: ObjectId, // may be null for a system-generated event
  action: String,
  changes: Object,   // constrained, structured before/after values
  createdAt: Date
}
```

Example action names:

- `issue.created`
- `issue.updated`
- `issue.status_changed`
- `issue.priority_changed`
- `issue.assignee_changed`
- `issue.project_changed`
- `comment.created`

**Rules**

- Generate activities from backend domain operations, never from a trusted client-supplied activity payload.
- Record only the details needed for an understandable history.
- Do not store passwords, session secrets, or other sensitive values.
- Decide whether activities are immutable. The recommended default is append-only.
- If an operation updates an issue and records activity, use a transaction when both writes must succeed together.

**Indexes**

- `{ issueId: 1, createdAt: -1 }`.
- `{ workspaceId: 1, createdAt: -1 }` if workspace activity feeds are implemented.

### 5.11 `notifications`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  recipientId: ObjectId,
  actorId: ObjectId, // optional
  type: String,
  resourceType: String,
  resourceId: ObjectId,
  readAt: Date,      // null when unread
  createdAt: Date
}
```

**Rules**

- Only create notifications for relevant recipients.
- Recheck resource access when retrieving or opening a notification.
- Avoid duplicate notifications for the same event and recipient where practical.
- Do not include sensitive resource content in notification payloads.
- Define retention and cleanup behavior as usage grows.

**Indexes**

- `{ recipientId: 1, readAt: 1, createdAt: -1 }`.
- `{ workspaceId: 1, recipientId: 1, createdAt: -1 }`.

### 5.12 `savedViews`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  ownerId: ObjectId,
  name: String,
  scope: String, // "issues" | "projects"
  filters: Object,
  sort: Object,
  visibleColumns: [String],
  visibility: String, // "private" | "workspace"
  createdAt: Date,
  updatedAt: Date
}
```

**Rules**

- Validate filter and sort fields against an allowlist.
- Never pass client-provided filters directly to MongoDB.
- Private views are visible only to their owner and authorized administrators where applicable.
- Workspace views are readable only by authorized workspace members.
- Keep view configuration bounded in size.

**Indexes**

- `{ workspaceId: 1, ownerId: 1, scope: 1 }`.
- `{ workspaceId: 1, visibility: 1, scope: 1 }`.

## 6. Status and Priority Rules

### Status categories

Supported categories:

- `backlog`
- `unstarted`
- `started`
- `completed`
- `canceled`

Teams may define labels such as "Todo" or "In Review", but each status must map to a supported category.

When an issue transitions:

- Set its status to a valid status configured for the team.
- Derive `statusCategory` from that configuration.
- Set `completedAt` when entering a completed state.
- Clear or update `completedAt` according to a documented rule when leaving a completed state.

### Priority values

Supported values:

- `urgent`
- `high`
- `medium`
- `low`
- `none`

Use the same values in the database, API, and frontend. Display labels may be capitalized in the UI.

## 7. Workspace Isolation and Authorization

For every request:

1. Authenticate the user.
2. Confirm active workspace membership.
3. Verify team or resource access.
4. Validate all referenced records.
5. Execute the operation with workspace-scoped queries.
6. Return only permitted fields.

Never rely on an ID being difficult to guess as an access-control mechanism.

For example, an issue lookup should be constrained to the user's authorized workspace or team scope. Do not fetch an arbitrary issue by `_id` and return it without checking authorization.

## 8. Deletion and Referential Integrity

MongoDB does not automatically cascade deletes across collections. Implement deletion behavior explicitly.

Before deleting a workspace, team, project, label, user, or issue, define:

- Whether deletion is allowed.
- Which records are retained, deleted, or reassigned.
- Whether soft deletion is required.
- How activity history is preserved.
- Whether the operation requires a transaction.

Recommended initial policy:

- Protect the final workspace owner.
- Prevent deleting a team that still contains active issues unless an explicit migration/deletion flow exists.
- For project deletion, require a defined policy for associated issues; preferably unlink issues rather than delete them automatically.
- On label deletion, remove the label reference from associated issues.
- Use soft deletion for comments if retaining discussion history is important.
- Do not hard-delete users if it would break required ownership or audit records; define account-deactivation behavior first.

## 9. Mongoose Implementation Rules

- Keep each model in its owning backend module.
- Use explicit schemas and enums.
- Enable timestamps where appropriate.
- Avoid unrestricted `strict: false` schemas.
- Never expose Mongoose documents directly without response shaping.
- Use `.select()` to avoid retrieving sensitive or unnecessary fields.
- Validate ObjectId inputs before querying.
- Handle duplicate-key errors explicitly.
- Avoid unbounded `.populate()` chains.
- Use transactions only where multi-document consistency requires them.
- Create indexes deliberately and review them before production.
- Do not depend on automatic production index creation without an operational plan.

## 10. Data Integrity Test Checklist

- [ ] Email uniqueness is enforced.
- [ ] Workspace membership uniqueness is enforced.
- [ ] Team keys are unique within a workspace.
- [ ] Team issue sequence and identifier are unique.
- [ ] Clients cannot select arbitrary issue identifiers.
- [ ] Issues cannot reference projects from another workspace or team.
- [ ] Labels cannot be associated outside their permitted scope.
- [ ] Unauthorized users cannot access another workspace's records.
- [ ] Only eligible users can be assigned to issues.
- [ ] Invalid status and priority values are rejected.
- [ ] Project progress is calculated consistently.
- [ ] Activities are generated by trusted backend logic.
- [ ] Notification access is authorized.
- [ ] Deletion behavior preserves required integrity.

## 11. Schema Change Policy

When changing the schema:

1. Update this document.
2. Update the Mongoose schema and validation.
3. Identify existing records that need migration.
4. Make migration scripts safe to rerun where practical.
5. Add or update indexes.
6. Add tests for new constraints and old-data compatibility.
7. Document deployment ordering if the application and schema cannot change simultaneously.

**Schema principle:** Prefer explicit, validated relationships and strong workspace boundaries over convenience shortcuts.
