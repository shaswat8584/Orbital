# Orbital — Technical Architecture Document

> **Status notice:** Orbital has migrated from MongoDB/Mongoose (MERN) to **PostgreSQL + Prisma + Supabase Auth**. Sections below referencing MongoDB, Mongoose, or `MONGODB_URI` are historical; see [`apps/api/prisma/schema.prisma`](./apps/api/prisma/schema.prisma) and [`README.md`](./README.md) for the current stack.

**Version:** 1.0  
**Status:** Initial architecture specification  
**Architecture style:** Modular monolith  
**Stack:** MERN  
**Language:** JavaScript only; no TypeScript

## 1. Purpose

This document defines Orbital's application architecture, technology choices, data model, API conventions, security boundaries, frontend structure, testing strategy, and deployment approach.

The architecture should be simple enough to implement and maintain with a small development team while supporting future growth.

## 2. Architecture Principles

1. Use a modular monolith instead of microservices.
2. Keep the backend responsible for business rules and authorization.
3. Organize code by feature and domain.
4. Keep workspace data isolated.
5. Prefer explicit, understandable implementations over premature abstractions.
6. Use JavaScript and JSX throughout the application.
7. Use REST APIs for initial client-server communication.
8. Add infrastructure only when a demonstrated requirement justifies it.
9. Test business rules and authorization boundaries.
10. Keep the interface consistent with `design.md`.

## 3. Technology Stack

| Layer                   | Technology                     | Purpose                           |
| ----------------------- | ------------------------------ | --------------------------------- |
| Frontend                | React                          | Component-based UI                |
| Frontend tooling        | Vite                           | Development and production builds |
| Language                | JavaScript + JSX               | Application code                  |
| Styling                 | Tailwind CSS                   | Utility-first styling             |
| UI icons                | Lucide React                   | Consistent interface icons        |
| Routing                 | React Router                   | Client-side navigation            |
| Server-state management | TanStack Query                 | API fetching and caching          |
| Forms                   | React Hook Form                | Form handling where useful        |
| Runtime validation      | Zod                            | Input and schema validation       |
| Backend                 | Node.js                        | JavaScript runtime                |
| HTTP framework          | Express                        | REST API                          |
| Database                | MongoDB                        | Persistent storage                |
| Database ODM            | Mongoose                       | Models, validation, and queries   |
| Authentication          | Secure server-managed sessions | Authenticated access              |
| Testing                 | Vitest                         | Unit and component tests          |
| API testing             | Supertest                      | Express integration tests         |
| End-to-end testing      | Playwright                     | Browser workflows                 |
| Deployment              | Docker                         | Reproducible environments         |

Use compatible, stable package versions and commit the lockfile. Avoid upgrading major dependencies without testing compatibility.

### Language constraint

Use `.js` and `.jsx` files. Do not introduce TypeScript, `.ts`, `.tsx`, or TypeScript-only tooling.

## 4. High-Level System Architecture

```text
┌───────────────────────────────────────┐
│             React Web App             │
│                                       │
│  Pages • Features • UI Components     │
│  Router • TanStack Query • Forms      │
└───────────────────┬───────────────────┘
                    │ HTTPS / JSON
                    ▼
┌───────────────────────────────────────┐
│           Express REST API            │
│                                       │
│  Routes and Middleware                │
│  Authentication and Authorization     │
│  Request Validation                   │
│  Controllers                          │
│  Domain Services                      │
│  Data Access                          │
└───────────────────┬───────────────────┘
                    │ Mongoose
                    ▼
┌───────────────────────────────────────┐
│               MongoDB                 │
│                                       │
│  Users • Workspaces • Teams           │
│  Issues • Projects • Comments         │
│  Labels • Activities • Notifications  │
└───────────────────────────────────────┘
```

The frontend communicates with the backend through a versioned REST API. The backend validates requests, enforces permissions, executes domain logic, and accesses MongoDB.

Do not allow the frontend to connect directly to MongoDB.

## 5. Repository Structure

Use a monorepo with npm workspaces to keep the frontend and backend together without mixing their responsibilities.

```text
orbital/
├── apps/
│   ├── web/
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   │   ├── ui/
│   │   │   │   └── layout/
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── workspace/
│   │   │   │   ├── teams/
│   │   │   │   ├── issues/
│   │   │   │   ├── projects/
│   │   │   │   ├── comments/
│   │   │   │   ├── search/
│   │   │   │   ├── notifications/
│   │   │   │   └── settings/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   ├── services/
│   │   │   ├── styles/
│   │   │   └── main.jsx
│   │   ├── index.html
│   │   └── package.json
│   │
│   └── api/
│       ├── src/
│       │   ├── config/
│       │   ├── middleware/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── workspaces/
│       │   │   ├── memberships/
│       │   │   ├── teams/
│       │   │   ├── issues/
│       │   │   ├── projects/
│       │   │   ├── comments/
│       │   │   ├── labels/
│       │   │   ├── activities/
│       │   │   ├── search/
│       │   │   ├── notifications/
│       │   │   └── saved-views/
│       │   ├── database/
│       │   ├── utils/
│       │   ├── app.js
│       │   └── server.js
│       └── package.json
│
├── docs/
│   ├── PRD.md
│   ├── TECHNICAL_ARCHITECTURE.md
│   └── design.md
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Each backend module should own its routes, controller, service, and model where applicable. Shared utilities belong in common directories only when genuinely reused.

Do not create a separate worker application or shared package until the project has a concrete need for it.

## 6. Backend Module Responsibilities

### Authentication

Responsible for:

- Registration and login.
- Password hashing and verification.
- Session creation, expiration, and invalidation.
- Logout and password-reset workflows.
- Authentication-related rate limits.

### Workspaces and memberships

Responsible for:

- Workspace creation and settings.
- Workspace membership.
- Invitations.
- Workspace role validation.
- Access to workspace-owned resources.

### Teams

Responsible for:

- Team creation and settings.
- Team membership.
- Team status configuration.
- Team-specific issue numbering.

### Issues

Responsible for:

- Issue CRUD operations.
- Identifier generation.
- Status and priority updates.
- Assignee and label associations.
- Project association.
- Filtering and pagination.
- Recording activity.

### Projects

Responsible for:

- Project CRUD operations.
- Project ownership.
- Team association.
- Project status.
- Associated issues and progress summaries.

### Comments and activities

Responsible for:

- Creating, editing, and deleting comments.
- Recording important changes.
- Retrieving issue discussion and history.
- Enforcing access permissions.

### Search and saved views

Responsible for:

- Search queries.
- Filter and sort validation.
- Saved-view persistence.
- Access control for personal and shared views.

### Notifications

Responsible for:

- Generating relevant in-app notifications.
- Listing notifications.
- Marking notifications as read.
- Preventing unnecessary duplicate notifications.

## 7. MongoDB Data Model

Use Mongoose models with explicit validation and indexes.

Every workspace-owned resource must have a `workspaceId` or an equally reliable ownership path. For critical operations, verify that related resources belong to the same workspace.

### 7.1 Users

Collection: `users`

```js
{
  _id: ObjectId,
  name: String,
  email: String,
  passwordHash: String,
  avatarUrl: String,
  preferences: {
    theme: String
  },
  createdAt: Date,
  updatedAt: Date
}
```

Requirements:

- Normalize email addresses.
- Enforce a unique email index.
- Never return `passwordHash` through API responses.
- Store only the password hash, never the original password.

### 7.2 Sessions

Use a server-side session store with persistent session records.

Sessions should contain or reference:

- Session identifier.
- User identifier.
- Creation and expiration timestamps.
- Relevant revocation metadata.

In production, use a persistent session store rather than Express's in-memory session store.

### 7.3 Workspaces

Collection: `workspaces`

```js
{
  _id: ObjectId,
  name: String,
  slug: String,
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
}
```

Enforce a unique workspace slug within the chosen scope. If slugs are globally unique, use a global unique index; otherwise define and document the scope explicitly.

### 7.4 Workspace memberships

Collection: `memberships`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  userId: ObjectId,
  role: String,
  status: String,
  createdAt: Date
}
```

Suggested roles:

- `owner`
- `admin`
- `member`

Suggested membership states:

- `invited`
- `active`
- `suspended`

Create a unique compound index on `{ workspaceId, userId }`.

Invitations should use secure, expiring tokens. Store a token hash rather than a reusable plaintext invitation secret.

### 7.5 Teams

Collection: `teams`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  name: String,
  key: String,
  description: String,
  issueCounter: Number,
  statuses: [
    {
      name: String,
      category: String,
      position: Number
    }
  ],
  createdAt: Date,
  updatedAt: Date
}
```

The team key is used to generate issue identifiers, such as `ENG-123`.

The `issueCounter` is used for team-level sequence allocation. Use an atomic database update to increment it.

Create a unique index on `{ workspaceId, key }`.

Do not reuse deleted issue sequence numbers.

### 7.6 Team memberships

Collection: `teamMemberships`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId,
  userId: ObjectId,
  role: String,
  createdAt: Date
}
```

Create a unique compound index on `{ teamId, userId }`.

Use this collection when team membership provides additional permissions or team-specific assignment rules.

### 7.7 Issues

Collection: `issues`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId,
  sequence: Number,
  identifier: String,

  title: String,
  description: String,

  status: String,
  statusCategory: String,
  priority: String,

  creatorId: ObjectId,
  assigneeId: ObjectId,

  projectId: ObjectId,
  labelIds: [ObjectId],

  dueDate: Date,

  createdAt: Date,
  updatedAt: Date,
  completedAt: Date
}
```

Optional fields should be absent or explicitly nullable according to a consistent project convention.

Important rules:

- The team must belong to the issue's workspace.
- The creator must be authorized to create issues in that team.
- An assignee must be eligible for assignment according to team policy.
- A project must belong to the same workspace and be compatible with the issue's team.
- Label associations must be validated against their permitted scope.
- `identifier` and `sequence` must be immutable after issue creation.
- The backend determines the identifier; clients cannot choose arbitrary identifiers.

Recommended indexes:

- Unique `{ teamId, sequence }`
- Unique `{ teamId, identifier }`
- `{ workspaceId, teamId, statusCategory, updatedAt }`
- `{ workspaceId, assigneeId, statusCategory }`
- `{ workspaceId, projectId, statusCategory }`
- `{ workspaceId, priority, updatedAt }`

Choose additional indexes based on actual query patterns. Avoid indexing every field.

For issue numbering, atomically allocate a sequence from the team document, then create the issue. Use a MongoDB transaction when multiple writes must succeed or fail together. If a sequence is allocated but issue creation fails, a gap is acceptable; uniqueness is more important than gapless numbering.

### 7.8 Projects

Collection: `projects`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId,

  name: String,
  description: String,
  status: String,

  ownerId: ObjectId,

  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date,
  completedAt: Date
}
```

Suggested statuses:

- `planned`
- `in_progress`
- `completed`
- `canceled`

A project belongs to one team in the initial design. If multi-team projects become a requirement, revise the data model explicitly rather than allowing ambiguous associations.

Recommended indexes:

- `{ workspaceId, teamId, status, updatedAt }`
- `{ workspaceId, ownerId, status }`

### 7.9 Comments

Collection: `comments`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  issueId: ObjectId,
  authorId: ObjectId,
  body: String,
  createdAt: Date,
  updatedAt: Date,
  deletedAt: Date
}
```

Use soft deletion if preserving discussion history is important. Deleted comments must not reveal their original contents through ordinary API responses.

Recommended index: `{ issueId, createdAt }`.

### 7.10 Labels

Collection: `labels`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  teamId: ObjectId,
  name: String,
  color: String,
  createdAt: Date,
  updatedAt: Date
}
```

Define whether each label is workspace-wide or team-specific. A workspace-wide label may use a null `teamId`; team-specific labels should reference a team in the same workspace.

Prevent duplicate names within the intended scope using appropriate indexes or carefully validated application logic.

### 7.11 Activities

Collection: `activities`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  issueId: ObjectId,
  actorId: ObjectId,
  action: String,
  changes: Object,
  createdAt: Date
}
```

Examples of actions:

- `issue.created`
- `issue.status_changed`
- `issue.priority_changed`
- `issue.assignee_changed`
- `issue.project_changed`
- `comment.created`

Activities should be generated by backend domain operations, not trusted from client-submitted activity payloads.

Avoid storing unnecessary sensitive information in activity records.

### 7.12 Notifications

Collection: `notifications`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  recipientId: ObjectId,
  actorId: ObjectId,
  type: String,
  resourceType: String,
  resourceId: ObjectId,
  readAt: Date,
  createdAt: Date
}
```

Notifications must be checked against the recipient's current access permissions when retrieved or opened.

Recommended index: `{ recipientId, readAt, createdAt }`.

### 7.13 Saved views

Collection: `savedViews`

```js
{
  _id: ObjectId,
  workspaceId: ObjectId,
  ownerId: ObjectId,
  name: String,
  scope: String,
  filters: Object,
  sort: Object,
  visibleColumns: [String],
  visibility: String,
  createdAt: Date,
  updatedAt: Date
}
```

Suggested scope values:

- `issues`
- `projects`

Suggested visibility:

- `private`
- `workspace`

Validate saved filter definitions against an allowlist. Never accept arbitrary MongoDB query operators directly from the client.

## 8. Data Integrity and Transactions

MongoDB does not automatically enforce relational consistency across documents.

The application must validate associations before writing:

- Issue and project workspace consistency.
- Team and workspace consistency.
- Membership and team consistency.
- Assignee eligibility.
- Label scope.
- Resource ownership and authorization.

Use transactions when a business operation requires multiple database writes to succeed together, such as creating an issue and recording its initial activity.

Transactions require a MongoDB deployment that supports them. Use an appropriate replica-set configuration in development and production.

For operations where an atomic single-document update is sufficient, prefer that simpler approach.

## 9. API Design

Base path:

`/api/v1`

Use REST conventions and JSON request and response bodies.

### Authentication

| Method | Endpoint                | Purpose         |
| ------ | ----------------------- | --------------- |
| POST   | `/auth/register`        | Register        |
| POST   | `/auth/login`           | Sign in         |
| POST   | `/auth/logout`          | Sign out        |
| GET    | `/auth/me`              | Current session |
| POST   | `/auth/forgot-password` | Request reset   |
| POST   | `/auth/reset-password`  | Reset password  |

### Workspaces and teams

| Method | Endpoint                               | Purpose                    |
| ------ | -------------------------------------- | -------------------------- |
| GET    | `/workspaces`                          | List accessible workspaces |
| POST   | `/workspaces`                          | Create workspace           |
| GET    | `/workspaces/:workspaceId`             | Workspace details          |
| PATCH  | `/workspaces/:workspaceId`             | Update workspace           |
| GET    | `/workspaces/:workspaceId/members`     | List members               |
| POST   | `/workspaces/:workspaceId/invitations` | Invite member              |
| GET    | `/workspaces/:workspaceId/teams`       | List teams                 |
| POST   | `/workspaces/:workspaceId/teams`       | Create team                |
| GET    | `/teams/:teamId`                       | Team details               |
| PATCH  | `/teams/:teamId`                       | Update team                |

### Issues

| Method | Endpoint                      | Purpose          |
| ------ | ----------------------------- | ---------------- |
| GET    | `/teams/:teamId/issues`       | List team issues |
| POST   | `/teams/:teamId/issues`       | Create issue     |
| GET    | `/issues/:issueId`            | Issue details    |
| PATCH  | `/issues/:issueId`            | Update issue     |
| DELETE | `/issues/:issueId`            | Delete issue     |
| GET    | `/issues/:issueId/comments`   | List comments    |
| POST   | `/issues/:issueId/comments`   | Add comment      |
| PATCH  | `/comments/:commentId`        | Edit comment     |
| DELETE | `/comments/:commentId`        | Delete comment   |
| GET    | `/issues/:issueId/activities` | Issue activity   |

### Projects

| Method | Endpoint                      | Purpose             |
| ------ | ----------------------------- | ------------------- |
| GET    | `/teams/:teamId/projects`     | List projects       |
| POST   | `/teams/:teamId/projects`     | Create project      |
| GET    | `/projects/:projectId`        | Project details     |
| PATCH  | `/projects/:projectId`        | Update project      |
| DELETE | `/projects/:projectId`        | Delete project      |
| GET    | `/projects/:projectId/issues` | List project issues |

### Search, saved views, and notifications

| Method | Endpoint                         | Purpose                    |
| ------ | -------------------------------- | -------------------------- |
| GET    | `/search`                        | Search permitted resources |
| GET    | `/saved-views`                   | List accessible views      |
| POST   | `/saved-views`                   | Create saved view          |
| PATCH  | `/saved-views/:viewId`           | Update saved view          |
| DELETE | `/saved-views/:viewId`           | Delete saved view          |
| GET    | `/notifications`                 | List notifications         |
| PATCH  | `/notifications/:notificationId` | Update read state          |
| POST   | `/notifications/mark-read`       | Mark notifications read    |

This is the initial API surface. Implement endpoints as their corresponding product requirements are built rather than generating every endpoint upfront.

### Request conventions

Use query parameters for pagination, filtering, and sorting.

Example:

`GET /api/v1/teams/:teamId/issues?status=started&priority=high&limit=25&cursor=...`

Requirements:

- Allowlist filter and sort fields.
- Validate pagination limits.
- Avoid unrestricted collection scans.
- Never accept raw MongoDB operators from client input.
- Return consistent error structures.
- Use appropriate HTTP status codes.

### Response format

A successful single-resource response may look like:

```json
{
  "data": {
    "id": "issue-id",
    "identifier": "ENG-123",
    "title": "Fix navigation state"
  }
}
```

A list response may look like:

```json
{
  "data": [],
  "pagination": {
    "nextCursor": null
  }
}
```

An error response may look like:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields",
    "details": []
  }
}
```

Do not expose stack traces, database errors, or sensitive internal implementation details in production responses.

## 10. Authentication and Authorization

Use server-managed sessions with secure, HTTP-only cookies.

### Session requirements

- `HttpOnly` enabled.
- `Secure` enabled in production.
- Appropriate `SameSite` policy.
- Session expiration and invalidation.
- Session ID rotation after authentication and privilege changes where appropriate.
- Persistent production session storage.
- CSRF protection for cookie-authenticated state-changing requests.

Configure CORS narrowly if the frontend and API use different origins. Never combine permissive credentialed CORS with untrusted origins.

Use a suitable password-hashing algorithm such as Argon2id or bcrypt with an appropriate work factor.

### Authorization requirements

Each protected request must:

1. Authenticate the user.
2. Verify workspace membership.
3. Check the required workspace or team role.
4. Verify resource ownership and scope.
5. Execute the permitted operation.
6. Return only authorized data.

Do not trust a `workspaceId`, `teamId`, or `userId` merely because it was supplied by the client.

For resource lookups, scope database queries by authorized workspace or team membership wherever practical. Avoid fetching an arbitrary resource and relying on its identifier alone.

Use rate limiting for authentication, invitations, password resets, and other abuse-prone endpoints.

## 11. Frontend Architecture

### Routing

Use React Router for routes such as:

- `/login`
- `/register`
- `/workspace/:workspaceId/issues`
- `/workspace/:workspaceId/my-issues`
- `/workspace/:workspaceId/projects`
- `/workspace/:workspaceId/projects/:projectId`
- `/workspace/:workspaceId/teams/:teamId`
- `/workspace/:workspaceId/teams/:teamId/issues`
- `/workspace/:workspaceId/settings`

Routes are illustrative and may be refined during implementation. Every route must enforce appropriate access through API responses; frontend route guards are not a security boundary.

### Server state

Use TanStack Query for:

- Fetching issues and projects.
- Caching query results.
- Invalidating stale data.
- Handling loading and error states.
- Mutations and controlled optimistic updates.

### Local UI state

Use React state for:

- Open dialogs.
- Dropdown visibility.
- Temporary form values.
- Selected rows.
- Local interaction state.

Use URL parameters for shareable filters and sorting.

Introduce Zustand only if shared UI state becomes sufficiently complex to justify it.

### API client

Create a centralized API client responsible for:

- Base URL configuration.
- Credential handling.
- JSON serialization.
- Error normalization.
- Consistent request behavior.

Do not duplicate fetch logic throughout individual components.

### UI implementation

Follow `design.md` for:

- Theme tokens.
- Sidebar and application shell.
- Issue list and board.
- Issue details.
- Project pages.
- Dialogs and command menu.
- Keyboard shortcuts.
- Responsive behavior.

Build reusable primitives for common UI patterns, but avoid turning every one-off element into a generic abstraction.

## 12. Validation and Error Handling

Validate requests at the API boundary using Zod or equivalent runtime validation.

Use Mongoose validation as a second layer, not as the only validation mechanism.

Separate:

- Request validation.
- Authentication and authorization errors.
- Domain rule violations.
- Database and infrastructure failures.

Use centralized Express error middleware.

The frontend should:

- Display field-level errors when available.
- Preserve form contents when recoverable.
- Provide retry controls for recoverable failures.
- Avoid displaying raw server messages for unexpected internal errors.

## 13. Activity and Notifications

Record activity when meaningful changes occur.

The service responsible for an issue update should determine which changes happened and record the corresponding activity.

Notifications should be generated only for relevant recipients, such as the newly assigned user or a person explicitly mentioned in a comment.

Avoid creating notifications for every activity event.

For the initial implementation, activity and notification creation can happen in the same backend operation when transactional consistency is required. If asynchronous delivery becomes necessary later, introduce a durable job or outbox mechanism rather than relying on unreliable in-process background tasks.

## 14. Real-Time Updates

Real-time updates are not required for the initial release.

Start with standard API requests, TanStack Query caching, and targeted query invalidation after mutations.

If collaborative real-time updates become a concrete requirement, introduce WebSockets or Socket.IO with:

- Authenticated connections.
- Workspace and resource-level authorization.
- Restricted event payloads.
- Server-side permission checks.
- Reconnection and stale-data handling.

Do not introduce a real-time infrastructure dependency before it is needed.

## 15. Performance and Scalability

Initial measures:

- Add indexes based on real query patterns.
- Paginate issue lists and activity feeds.
- Select only the required fields.
- Avoid unbounded document population.
- Keep API response shapes compact.
- Cache suitable read-heavy data where correctness allows.
- Use atomic updates for counters and simple state transitions.
- Profile slow database queries.

For issue search, begin with indexed fields and MongoDB-supported search mechanisms appropriate to the deployment. Add dedicated search infrastructure only if usage and relevance requirements justify it.

Keep the monolith modular so individual workloads can be extracted later if necessary.

## 16. Security and Operational Requirements

- Keep secrets in environment variables or a managed secrets store.
- Commit `.env.example`, never real production secrets.
- Validate uploaded or externally supplied data if those capabilities are added.
- Configure request size limits.
- Apply secure HTTP headers.
- Restrict allowed origins.
- Sanitize rich text before rendering it as HTML.
- Use structured application logging.
- Avoid logging passwords, session secrets, reset tokens, or sensitive comment content.
- Maintain database backups and test restoration procedures.
- Monitor application errors, database health, and API latency.

Do not store secrets in Vite-exposed variables. Any `VITE_*` variable can be included in the browser bundle.

## 17. Testing Strategy

### Unit tests

Test domain logic such as:

- Permission checks.
- Status transitions.
- Issue identifier formatting.
- Project progress calculations.
- Filter validation.
- Notification recipient selection.

### API integration tests

Test:

- Registration and login.
- Session validation.
- Workspace membership checks.
- Cross-workspace access prevention.
- Team membership and permissions.
- Issue creation and identifier uniqueness.
- Project association validation.
- Comment authorization.
- Saved-view visibility.

### Frontend tests

Test:

- Forms and validation.
- Issue creation and editing.
- Filters and sorting.
- Dialog keyboard behavior.
- Loading, empty, and error states.
- Theme behavior.

### End-to-end tests

Use Playwright to verify complete workflows:

1. Register and create a workspace.
2. Create a team.
3. Create an issue.
4. Assign it and update its status.
5. Create a project and associate issues.
6. Comment on an issue.
7. Search and filter issues.
8. Verify that unauthorized workspace access is rejected.

Prioritize authorization and core workflows over superficial snapshot coverage.

## 18. Environment and Deployment

### Environment variables

An example configuration:

```dotenv
NODE_ENV=development
PORT=5000
WEB_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/orbital
SESSION_SECRET=replace-with-a-long-random-secret
SESSION_COOKIE_NAME=orbital.sid
```

Add email-provider or other integration variables only when the corresponding feature is approved and implemented.

The session secret must be generated securely and must not be committed to version control.

### Development

Run the React development server and Express API independently.

Configure Vite's development proxy or an equivalent local setup so API calls use a consistent path.

### Production

A simple initial deployment may consist of:

- A built React frontend served through a static host or reverse proxy.
- An Express API service.
- A MongoDB deployment.
- A persistent session store, if separate from the primary database.

Use HTTPS, secure cookie settings, environment-specific configuration, logging, monitoring, and backups.

Docker may be used to standardize local development and production builds.

## 19. Implementation Sequence

### Phase 1: Project foundation

- Initialize the monorepo and npm workspaces.
- Set up React, Vite, Tailwind, and Express.
- Configure environment validation.
- Connect MongoDB.
- Set up linting, formatting, and testing.
- Establish the UI theme and application shell.

### Phase 2: Authentication and tenancy

- Implement users and sessions.
- Implement workspaces and memberships.
- Implement workspace authorization middleware.
- Implement teams and team membership.
- Add tests for cross-workspace access.

### Phase 3: Issue management

- Implement team status configuration.
- Implement atomic issue numbering.
- Implement issue CRUD.
- Implement assignees, priorities, and labels.
- Build the issue list, board, and detail interface.
- Record activity for important changes.

### Phase 4: Projects and collaboration

- Implement projects and their lifecycle.
- Associate issues with projects.
- Implement comments.
- Implement project progress summaries.
- Build project views and activity history.

### Phase 5: Productivity

- Implement search, filters, and sorting.
- Implement keyboard navigation and command menu.
- Implement saved views.
- Implement the in-app notification inbox.

### Phase 6: Production readiness

- Complete responsive behavior and accessibility.
- Review authentication and authorization.
- Test data integrity and failure handling.
- Optimize slow queries.
- Configure deployment, backups, and monitoring.

## 20. Architecture Decisions and Boundaries

The initial system deliberately avoids unnecessary infrastructure.

- No microservices.
- No separate worker application unless needed.
- No mandatory Redis dependency.
- No real-time transport until a real requirement emerges.
- No dedicated search service until database search becomes insufficient.
- No complex event bus for basic CRUD operations.
- No TypeScript.
- No cycles, AI functionality, or GitHub integration.

These are deliberate scope and complexity decisions, not limitations that prevent future evolution.

## 21. Definition of Done

A feature is complete when:

- Its business rules are implemented in the correct backend module.
- Requests are validated.
- Authentication and authorization are enforced.
- Related data is checked for workspace consistency.
- Relevant indexes exist.
- Loading, success, and error states are implemented in the UI.
- Automated tests cover important success and failure paths.
- API and environment requirements are documented.
- The interface follows `design.md`.
- No feature outside the approved scope has been introduced accidentally.

**Architecture objective:** Deliver a secure, maintainable MERN application that prioritizes issues, projects, and team collaboration while keeping the codebase understandable for a small development team.
