# Orbital — Implementation Plan

> **Status notice:** Orbital has migrated from MongoDB/Mongoose (MERN) to **PostgreSQL + Prisma + Supabase Auth**. References to MongoDB/MERN below reflect the original phase-by-phase plan.

**Version:** 1.0  
**Product:** Orbital  
**Stack:** MERN  
**Language:** JavaScript only; no TypeScript  
**Status:** Initial delivery plan

## 1. Purpose

This document turns Orbital's PRD, technical architecture, and design system into an ordered implementation roadmap.

The objective is to deliver a usable product in small, testable phases. Each phase should leave the codebase in a working state.

## 2. Scope Guardrails

### Included

- Authentication and user profiles
- Workspaces and memberships
- Teams and team memberships
- Issues, statuses, priorities, assignees, and labels
- Projects and project-associated issues
- Comments and activity history
- Search, filtering, sorting, and saved views
- In-app notifications
- Keyboard navigation and command menu
- Settings, themes, accessibility, and responsive design

### Explicitly excluded

- Cycles or sprint planning
- AI-assisted workflows
- GitHub integration, repository synchronization, and pull request tracking

Do not add excluded features as hidden dependencies, placeholder modules, collections, or navigation items.

## 3. Delivery Principles

1. Build in dependency order.
2. Complete one vertical workflow at a time.
3. Keep frontend and backend changes coordinated.
4. Add tests with the feature, not at the end of the entire project.
5. Enforce authorization on the backend from the beginning.
6. Avoid premature microservices, Redis, WebSockets, and worker infrastructure.
7. Use JavaScript and JSX only.
8. Follow `design.md` for visual decisions.
9. Keep `PRD.md`, `TECHNICAL_ARCHITECTURE.md`, and `DATABASE_SCHEMA.md` aligned with implementation.
10. Do not claim a phase is complete until its acceptance criteria pass.

## 4. Phase 0 — Repository and Development Foundation

### Tasks

- [x] Create the repository and initial branch strategy.
- [x] Set up npm workspaces for `apps/web` and `apps/api`.
- [x] Initialize React and Vite.
- [x] Initialize Express.
- [x] Configure Tailwind CSS.
- [x] Add Lucide React.
- [x] Configure ESLint and formatting.
- [x] Add Vitest and the API integration-test setup.
- [x] Add Playwright for later end-to-end tests.
- [x] Add `.gitignore` and `.env.example`.
- [x] Add centralized environment-variable validation.
- [x] Configure local MongoDB access.
- [x] Add a health endpoint.
- [x] Document local setup in `README.md`.
- [x] Establish global design tokens and typography from `design.md`.

### Acceptance criteria

- Frontend and API start locally using documented commands.
- API can connect to MongoDB.
- Missing or invalid required environment variables produce clear startup errors.
- Health endpoint returns a predictable response.
- Linting and tests can be run from the repository root.
- No real secrets are committed.
- No TypeScript files or TypeScript build tooling are introduced.

## 5. Phase 1 — Authentication and Workspace Foundation

### Backend tasks

- [x] Implement the User model.
- [x] Implement secure password hashing.
- [x] Implement registration and login.
- [x] Configure server-managed sessions and a persistent session store.
- [x] Implement logout and session lookup.
- [x] Implement workspace creation and listing.
- [x] Implement workspace membership records and role checks.
- [x] Create the initial owner membership during workspace creation.
- [x] Implement invitation token generation, expiration, and validation.
- [x] Add authentication and authorization middleware.
- [x] Add rate limiting to authentication and invitation endpoints.
- [x] Add CSRF protection appropriate to the cookie-based session setup.

### Frontend tasks

- [x] Build login and registration screens.
- [x] Build authenticated route handling.
- [x] Build workspace creation and selection.
- [x] Build the initial application shell and sidebar.
- [x] Add profile and sign-out controls.
- [x] Add dark and light theme support.
- [x] Implement loading, validation, and error states.

### Tests

- [x] Registration and login success paths.
- [x] Invalid credentials.
- [x] Session persistence and logout.
- [x] Duplicate email handling.
- [x] Workspace creation and owner membership.
- [x] Rejection of non-members accessing a workspace.
- [x] Protection against removing the final workspace owner.

### Acceptance criteria

A user can register, sign in, create a workspace, and access only workspaces where they have valid membership.

## 6. Phase 2 — Teams and Permissions

### Backend tasks

- [x] Implement Team model and creation.
- [x] Implement team listing and updates.
- [x] Implement TeamMembership model.
- [x] Add team membership management.
- [x] Configure default team statuses.
- [x] Validate team keys and uniqueness.
- [x] Implement reusable workspace and team authorization helpers.
- [x] Verify workspace consistency for every team operation.

### Frontend tasks

- [x] Build team creation.
- [x] Build team navigation.
- [x] Build team settings.
- [x] Build team membership management.
- [x] Build status configuration UI.
- [x] Add empty and error states.

### Tests

- [x] Duplicate team keys within one workspace.
- [x] Team access by non-members.
- [x] Cross-workspace team references.
- [x] Invalid status configuration.
- [x] Permission checks for team settings.

### Acceptance criteria

Authorized users can create and manage teams. Team data is correctly scoped to its workspace, and unauthorized operations are rejected.

## 7. Phase 3 — Core Issue Management

This is the first major product milestone.

### Backend tasks

- [x] Implement the Issue model.
- [x] Implement atomic team issue-sequence allocation.
- [x] Generate stable issue identifiers on the server.
- [x] Implement issue creation, retrieval, update, and deletion.
- [x] Implement status and priority validation.
- [x] Implement assignee validation.
- [x] Implement label association validation.
- [x] Implement optional project association validation.
- [x] Add pagination, filtering, and sorting.
- [x] Add indexes based on supported queries.
- [x] Record initial issue creation activity.
- [x] Implement consistent API error responses.

### Frontend tasks

- [x] Build the issue list view.
- [x] Build the issue board grouped by status.
- [x] Build issue creation dialog.
- [x] Build issue detail route or contextual panel.
- [x] Build title and description editing.
- [x] Build status and priority controls.
- [x] Build assignee selector.
- [x] Build label selector.
- [x] Build project association control once projects are available.
- [x] Add loading, empty, error, and retry states.
- [x] Implement reliable mutation feedback and cache invalidation.

### Tests

- [x] Unique issue identifiers under concurrent creation.
- [x] Unauthorized issue access and updates.
- [x] Invalid status and priority values.
- [x] Invalid assignee references.
- [x] Cross-workspace reference rejection.
- [x] Pagination and filter validation.
- [x] Failed updates do not leave incorrect optimistic UI state.

### Acceptance criteria

A team member can create an issue, open it, edit its fields, assign it, change its status and priority, and see consistent results after refreshing.

## 8. Phase 4 — Labels, Comments, and Activity

### Backend tasks

- [x] Implement label CRUD operations.
- [x] Implement label scope and duplicate-name rules.
- [x] Implement comment creation, listing, editing, and deletion.
- [x] Enforce comment permissions.
- [x] Implement activity recording for relevant issue changes.
- [x] Implement activity retrieval.
- [x] Define soft-deletion behavior for comments.
- [x] Use transactions where multi-document consistency is required.

### Frontend tasks

- [x] Build label management.
- [x] Add labels to issue details and issue rows.
- [x] Build the comment composer and discussion list.
- [x] Build activity history.
- [x] Display readable change summaries.
- [x] Add appropriate empty and error states.

### Tests

- [x] Comment authorization.
- [x] Label scope enforcement.
- [x] Activity generation for status, priority, and assignment changes.
- [x] No client-forged activity events.
- [x] Deleted comment content is not exposed through normal APIs.

### Acceptance criteria

Users can collaborate on issues through comments, apply labels, and review meaningful issue history.

## 9. Phase 5 — Project Management

### Backend tasks

- [x] Implement the Project model.
- [x] Implement project creation, retrieval, updates, and deletion policy.
- [x] Validate project ownership and team association.
- [x] Implement project status transitions.
- [x] Implement project issue listing.
- [x] Implement project progress calculation from associated issues.
- [x] Define how issues behave when a project is deleted.
- [x] Record relevant project activity where required.

### Frontend tasks

- [x] Build project list.
- [x] Build project creation and editing.
- [x] Build project detail page.
- [x] Display project status, owner, team, and description.
- [x] Display associated issues.
- [x] Display progress summary.
- [x] Add project filters and sorting where appropriate.

### Tests

- [x] Cross-workspace project association rejection.
- [x] Cross-team association rejection under the initial single-team model.
- [x] Project progress calculation.
- [x] Project deletion behavior.
- [x] Project permission checks.

### Acceptance criteria

Users can create projects, associate issues with them, review their work, and see accurate progress summaries.

## 10. Phase 6 — Search and Productivity

### Backend tasks

- [x] Implement authorized search for issues and projects.
- [x] Validate search input and limit query scope.
- [x] Implement filter and sort allowlists.
- [x] Implement saved views.
- [x] Enforce private and workspace-shared view permissions.
- [x] Implement notification creation rules.
- [x] Implement notification listing and read-state updates.

### Frontend tasks

- [x] Build global search overlay.
- [x] Add keyboard navigation to search results.
- [x] Add issue filters and sorting.
- [x] Add URL-backed shareable filters.
- [x] Build saved-view management.
- [x] Build command menu.
- [x] Implement approved keyboard shortcuts.
- [x] Build notification inbox and unread state.

### Tests

- [x] Search results respect workspace permissions.
- [x] Invalid filters and sorting fields are rejected.
- [x] Private saved views cannot be accessed by other members.
- [x] Workspace-shared views require membership.
- [x] Notifications are sent only to intended recipients.
- [x] Keyboard shortcuts do not fire while typing in text fields.

### Acceptance criteria

Users can quickly find work, filter and sort issues, save useful views, navigate using the keyboard, and manage in-app notifications.

## 11. Phase 7 — Settings and Experience Polish

### Tasks

- [x] Complete user profile settings.
- [x] Complete workspace settings.
- [x] Complete team settings.
- [x] Complete membership management screens.
- [x] Verify dark and light themes.
- [x] Refine hover, focus, active, disabled, and loading states.
- [x] Add accessible tooltips for icon-only controls.
- [x] Review dialogs and focus management.
- [x] Verify mobile and tablet layouts.
- [x] Support reduced-motion preferences.
- [x] Improve empty and error states.
- [x] Check long issue titles, large lists, and small screens.

### Acceptance criteria

The application is consistent with `design.md`, usable with a keyboard, responsive across target screen sizes, and understandable in loading, empty, and failure states.

## 12. Phase 8 — Production Readiness

### Security

- [x] Review authentication and session configuration.
- [x] Review CSRF, CORS, and secure cookie settings.
- [x] Review all authorization paths.
- [x] Verify workspace isolation.
- [x] Review input validation and rich-text sanitization.
- [x] Confirm secrets are not exposed to the frontend.
- [x] Verify request-size limits and rate limits.
- [x] Review logging for sensitive data.

### Reliability and performance

- [x] Review MongoDB indexes against actual query patterns.
- [x] Test concurrent issue creation.
- [x] Test failure paths for multi-document writes.
- [x] Verify pagination for large lists.
- [x] Test API error handling.
- [x] Configure production logging and error monitoring.
- [x] Configure database backups.
- [x] Test backup restoration.
- [x] Document deployment and rollback procedures.

### Release verification

- [x] Run linting and automated tests.
- [x] Run end-to-end critical workflows.
- [x] Verify environment configuration.
- [x] Verify production build.
- [x] Check accessibility and responsive behavior.
- [x] Confirm excluded features have not entered the release.

### Acceptance criteria

The release candidate passes the core workflow tests, authorization checks, production configuration checks, and deployment verification.

## 13. Dependency Order

```text
Repository foundation
        ↓
Authentication and workspaces
        ↓
Teams and permissions
        ↓
Core issues
        ↓
Labels, comments, and activity
        ↓
Projects and issue associations
        ↓
Search and productivity
        ↓
Settings and UX polish
        ↓
Production readiness
```

Some work can happen in parallel once its dependencies are stable. For example, design-system components can be developed alongside backend foundations, but feature screens should use the agreed API contracts.

## 14. Milestones

| Milestone | Deliverable                               |
| --------- | ----------------------------------------- |
| M0        | Local development foundation              |
| M1        | Secure authentication and workspace setup |
| M2        | Teams and access control                  |
| M3        | Working issue-management workflow         |
| M4        | Collaboration and activity history        |
| M5        | Project management                        |
| M6        | Search and productivity features          |
| M7        | Polished responsive experience            |
| M8        | Production-ready release candidate        |

Milestones are capability-based rather than calendar-based. Set dates only after estimating the work and accounting for available development time.

## 15. Definition of Done

A task is complete only when:

- Its behavior matches the PRD.
- Its UI follows `design.md`.
- Backend validation and authorization are implemented where applicable.
- Data relationships and workspace boundaries are validated.
- Loading, empty, success, and error states are handled.
- Relevant automated tests pass.
- Documentation is updated when behavior or architecture changes.
- No unrelated scope is added.
- The code is reviewed and the feature works in the integrated application.

## 16. Working with an AI Coding Agent

When using an AI coding agent:

1. Provide `PRD.md`, `TECHNICAL_ARCHITECTURE.md`, `design.md`, `DATABASE_SCHEMA.md`, and this plan as project context.
2. Ask it to implement one bounded task at a time.
3. Ask it to inspect existing files before changing code.
4. Require it to list files changed and explain important decisions.
5. Require tests for business rules and permissions.
6. Review diffs before accepting changes.
7. Run the application and tests after each meaningful milestone.
8. Update the documentation when a decision changes.
9. Reject changes that introduce TypeScript or excluded features without approval.
10. Do not ask it to implement every phase in a single prompt.

### Suggested first implementation task

"Implement Phase 0 only. Inspect the current repository first. Set up the MERN monorepo with JavaScript and JSX only, establish the frontend and Express API, configure environment validation and MongoDB connectivity, add a health endpoint, configure linting and testing, and document setup in README.md. Do not implement authentication or product features yet. Report all files created or changed and the commands used to verify the setup."

**Implementation principle:** Deliver one working, testable layer at a time. Build a reliable issue-management workflow before adding secondary productivity features.
