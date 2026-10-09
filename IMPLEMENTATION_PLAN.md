# Orbital — Implementation Plan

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

- [ ] Create the repository and initial branch strategy.
- [ ] Set up npm workspaces for `apps/web` and `apps/api`.
- [ ] Initialize React and Vite.
- [ ] Initialize Express.
- [ ] Configure Tailwind CSS.
- [ ] Add Lucide React.
- [ ] Configure ESLint and formatting.
- [ ] Add Vitest and the API integration-test setup.
- [ ] Add Playwright for later end-to-end tests.
- [ ] Add `.gitignore` and `.env.example`.
- [ ] Add centralized environment-variable validation.
- [ ] Configure local MongoDB access.
- [ ] Add a health endpoint.
- [ ] Document local setup in `README.md`.
- [ ] Establish global design tokens and typography from `design.md`.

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

- [ ] Implement the User model.
- [ ] Implement secure password hashing.
- [ ] Implement registration and login.
- [ ] Configure server-managed sessions and a persistent session store.
- [ ] Implement logout and session lookup.
- [ ] Implement workspace creation and listing.
- [ ] Implement workspace membership records and role checks.
- [ ] Create the initial owner membership during workspace creation.
- [ ] Implement invitation token generation, expiration, and validation.
- [ ] Add authentication and authorization middleware.
- [ ] Add rate limiting to authentication and invitation endpoints.
- [ ] Add CSRF protection appropriate to the cookie-based session setup.

### Frontend tasks

- [ ] Build login and registration screens.
- [ ] Build authenticated route handling.
- [ ] Build workspace creation and selection.
- [ ] Build the initial application shell and sidebar.
- [ ] Add profile and sign-out controls.
- [ ] Add dark and light theme support.
- [ ] Implement loading, validation, and error states.

### Tests

- [ ] Registration and login success paths.
- [ ] Invalid credentials.
- [ ] Session persistence and logout.
- [ ] Duplicate email handling.
- [ ] Workspace creation and owner membership.
- [ ] Rejection of non-members accessing a workspace.
- [ ] Protection against removing the final workspace owner.

### Acceptance criteria

A user can register, sign in, create a workspace, and access only workspaces where they have valid membership.

## 6. Phase 2 — Teams and Permissions

### Backend tasks

- [ ] Implement Team model and creation.
- [ ] Implement team listing and updates.
- [ ] Implement TeamMembership model.
- [ ] Add team membership management.
- [ ] Configure default team statuses.
- [ ] Validate team keys and uniqueness.
- [ ] Implement reusable workspace and team authorization helpers.
- [ ] Verify workspace consistency for every team operation.

### Frontend tasks

- [ ] Build team creation.
- [ ] Build team navigation.
- [ ] Build team settings.
- [ ] Build team membership management.
- [ ] Build status configuration UI.
- [ ] Add empty and error states.

### Tests

- [ ] Duplicate team keys within one workspace.
- [ ] Team access by non-members.
- [ ] Cross-workspace team references.
- [ ] Invalid status configuration.
- [ ] Permission checks for team settings.

### Acceptance criteria

Authorized users can create and manage teams. Team data is correctly scoped to its workspace, and unauthorized operations are rejected.

## 7. Phase 3 — Core Issue Management

This is the first major product milestone.

### Backend tasks

- [ ] Implement the Issue model.
- [ ] Implement atomic team issue-sequence allocation.
- [ ] Generate stable issue identifiers on the server.
- [ ] Implement issue creation, retrieval, update, and deletion.
- [ ] Implement status and priority validation.
- [ ] Implement assignee validation.
- [ ] Implement label association validation.
- [ ] Implement optional project association validation.
- [ ] Add pagination, filtering, and sorting.
- [ ] Add indexes based on supported queries.
- [ ] Record initial issue creation activity.
- [ ] Implement consistent API error responses.

### Frontend tasks

- [ ] Build the issue list view.
- [ ] Build the issue board grouped by status.
- [ ] Build issue creation dialog.
- [ ] Build issue detail route or contextual panel.
- [ ] Build title and description editing.
- [ ] Build status and priority controls.
- [ ] Build assignee selector.
- [ ] Build label selector.
- [ ] Build project association control once projects are available.
- [ ] Add loading, empty, error, and retry states.
- [ ] Implement reliable mutation feedback and cache invalidation.

### Tests

- [ ] Unique issue identifiers under concurrent creation.
- [ ] Unauthorized issue access and updates.
- [ ] Invalid status and priority values.
- [ ] Invalid assignee references.
- [ ] Cross-workspace reference rejection.
- [ ] Pagination and filter validation.
- [ ] Failed updates do not leave incorrect optimistic UI state.

### Acceptance criteria

A team member can create an issue, open it, edit its fields, assign it, change its status and priority, and see consistent results after refreshing.

## 8. Phase 4 — Labels, Comments, and Activity

### Backend tasks

- [ ] Implement label CRUD operations.
- [ ] Implement label scope and duplicate-name rules.
- [ ] Implement comment creation, listing, editing, and deletion.
- [ ] Enforce comment permissions.
- [ ] Implement activity recording for relevant issue changes.
- [ ] Implement activity retrieval.
- [ ] Define soft-deletion behavior for comments.
- [ ] Use transactions where multi-document consistency is required.

### Frontend tasks

- [ ] Build label management.
- [ ] Add labels to issue details and issue rows.
- [ ] Build the comment composer and discussion list.
- [ ] Build activity history.
- [ ] Display readable change summaries.
- [ ] Add appropriate empty and error states.

### Tests

- [ ] Comment authorization.
- [ ] Label scope enforcement.
- [ ] Activity generation for status, priority, and assignment changes.
- [ ] No client-forged activity events.
- [ ] Deleted comment content is not exposed through normal APIs.

### Acceptance criteria

Users can collaborate on issues through comments, apply labels, and review meaningful issue history.

## 9. Phase 5 — Project Management

### Backend tasks

- [ ] Implement the Project model.
- [ ] Implement project creation, retrieval, updates, and deletion policy.
- [ ] Validate project ownership and team association.
- [ ] Implement project status transitions.
- [ ] Implement project issue listing.
- [ ] Implement project progress calculation from associated issues.
- [ ] Define how issues behave when a project is deleted.
- [ ] Record relevant project activity where required.

### Frontend tasks

- [ ] Build project list.
- [ ] Build project creation and editing.
- [ ] Build project detail page.
- [ ] Display project status, owner, team, and description.
- [ ] Display associated issues.
- [ ] Display progress summary.
- [ ] Add project filters and sorting where appropriate.

### Tests

- [ ] Cross-workspace project association rejection.
- [ ] Cross-team association rejection under the initial single-team model.
- [ ] Project progress calculation.
- [ ] Project deletion behavior.
- [ ] Project permission checks.

### Acceptance criteria

Users can create projects, associate issues with them, review their work, and see accurate progress summaries.

## 10. Phase 6 — Search and Productivity

### Backend tasks

- [ ] Implement authorized search for issues and projects.
- [ ] Validate search input and limit query scope.
- [ ] Implement filter and sort allowlists.
- [ ] Implement saved views.
- [ ] Enforce private and workspace-shared view permissions.
- [ ] Implement notification creation rules.
- [ ] Implement notification listing and read-state updates.

### Frontend tasks

- [ ] Build global search overlay.
- [ ] Add keyboard navigation to search results.
- [ ] Add issue filters and sorting.
- [ ] Add URL-backed shareable filters.
- [ ] Build saved-view management.
- [ ] Build command menu.
- [ ] Implement approved keyboard shortcuts.
- [ ] Build notification inbox and unread state.

### Tests

- [ ] Search results respect workspace permissions.
- [ ] Invalid filters and sorting fields are rejected.
- [ ] Private saved views cannot be accessed by other members.
- [ ] Workspace-shared views require membership.
- [ ] Notifications are sent only to intended recipients.
- [ ] Keyboard shortcuts do not fire while typing in text fields.

### Acceptance criteria

Users can quickly find work, filter and sort issues, save useful views, navigate using the keyboard, and manage in-app notifications.

## 11. Phase 7 — Settings and Experience Polish

### Tasks

- [ ] Complete user profile settings.
- [ ] Complete workspace settings.
- [ ] Complete team settings.
- [ ] Complete membership management screens.
- [ ] Verify dark and light themes.
- [ ] Refine hover, focus, active, disabled, and loading states.
- [ ] Add accessible tooltips for icon-only controls.
- [ ] Review dialogs and focus management.
- [ ] Verify mobile and tablet layouts.
- [ ] Support reduced-motion preferences.
- [ ] Improve empty and error states.
- [ ] Check long issue titles, large lists, and small screens.

### Acceptance criteria

The application is consistent with `design.md`, usable with a keyboard, responsive across target screen sizes, and understandable in loading, empty, and failure states.

## 12. Phase 8 — Production Readiness

### Security

- [ ] Review authentication and session configuration.
- [ ] Review CSRF, CORS, and secure cookie settings.
- [ ] Review all authorization paths.
- [ ] Verify workspace isolation.
- [ ] Review input validation and rich-text sanitization.
- [ ] Confirm secrets are not exposed to the frontend.
- [ ] Verify request-size limits and rate limits.
- [ ] Review logging for sensitive data.

### Reliability and performance

- [ ] Review MongoDB indexes against actual query patterns.
- [ ] Test concurrent issue creation.
- [ ] Test failure paths for multi-document writes.
- [ ] Verify pagination for large lists.
- [ ] Test API error handling.
- [ ] Configure production logging and error monitoring.
- [ ] Configure database backups.
- [ ] Test backup restoration.
- [ ] Document deployment and rollback procedures.

### Release verification

- [ ] Run linting and automated tests.
- [ ] Run end-to-end critical workflows.
- [ ] Verify environment configuration.
- [ ] Verify production build.
- [ ] Check accessibility and responsive behavior.
- [ ] Confirm excluded features have not entered the release.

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
