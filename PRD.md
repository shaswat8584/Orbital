# Orbital — Product Requirements Document

**Version:** 1.0  
**Status:** Initial product specification  
**Platform:** Web application  
**Target users:** Software development teams  
**Product category:** Project and issue management

## 1. Product Overview

Orbital is a modern project-management platform for software development teams. It helps teams organize projects, track issues, assign work, collaborate on tasks, and understand progress through a fast, focused interface.

The product takes inspiration from Linear's emphasis on speed, minimalism, keyboard navigation, and information density while maintaining its own identity and workflows.

### Product vision

Build a reliable, intuitive workspace where software teams can manage their work without unnecessary complexity.

### Problem statement

Development teams often use disconnected tools for task tracking, project coordination, team communication, and progress monitoring. These workflows can become fragmented, cluttered, and difficult to maintain.

Orbital aims to centralize the essential project-management workflow in one consistent interface.

## 2. Goals and Non-Goals

### Goals

- Provide reliable issue tracking and project management.
- Support multiple workspaces, teams, and members.
- Make issue creation, assignment, and status updates fast.
- Enable collaboration through comments and activity history.
- Provide useful search, filtering, sorting, and saved views.
- Support keyboard-first navigation.
- Offer polished dark and light themes.
- Provide a responsive interface for desktop, tablet, and mobile.
- Maintain a secure foundation for multi-tenant usage.

### Non-goals

The initial product will not include:

- Cycles, sprints, or sprint planning.
- AI-assisted features or AI integrations.
- GitHub integration, pull request tracking, or repository synchronization.
- A general-purpose chat application.
- Advanced resource planning or financial management.
- A complex workflow automation engine.
- Native desktop or mobile applications.

These features are outside the approved scope and should not be implemented as part of the initial product.

## 3. Target Users and Roles

### Target users

**Workspace owner:** Creates and manages a workspace, members, and workspace settings.

**Workspace administrator:** Manages workspace configuration and membership when granted permission.

**Team member:** Creates issues, manages assigned work, comments, and participates in projects.

**Project owner:** Coordinates project progress, manages project details, and reviews associated issues.

A user may have different roles in different workspaces.

### Permission principles

- Workspace data must remain isolated between workspaces.
- Workspace roles determine workspace-level permissions.
- Team membership controls access to team-specific functionality where applicable.
- Project ownership does not automatically grant administrative access to the entire workspace.
- Every protected action must be authorized by the backend.

The initial role model should be simple: workspace owner, workspace admin, and member. Additional roles should only be introduced when a concrete use case requires them.

## 4. Product Scope and Requirements

Requirements use the following priorities:

- **P0:** Required for the initial usable release.
- **P1:** Important after the core workflow is stable.
- **P2:** Optional enhancement.

### FR-01: Authentication and accounts — P0

Users must be able to:

- Register an account.
- Sign in and sign out.
- Access their authenticated workspace.
- View and update basic profile information.
- Change their password or use a secure password-reset flow.
- Maintain authenticated sessions securely.

The system must handle invalid credentials, expired sessions, duplicate accounts, and unauthorized access.

### FR-02: Workspaces — P0

Users must be able to:

- Create a workspace.
- View workspaces they belong to.
- Switch between accessible workspaces.
- Invite members.
- View and manage workspace membership according to their role.
- Configure basic workspace settings.

Each workspace must have a unique identifier and its own data boundary.

### FR-03: Teams — P0

Users must be able to:

- Create teams within a workspace.
- View teams they can access.
- Add or remove team members with appropriate permissions.
- Configure team details.
- Access team-specific issues and projects.

Each team belongs to exactly one workspace.

### FR-04: Issues — P0

Users must be able to create, view, update, and delete issues when authorized.

An issue should support:

- Unique identifier, such as `ENG-123`.
- Title.
- Description.
- Status.
- Priority.
- Creator.
- Optional assignee.
- Labels.
- Optional project association.
- Optional due date.
- Created and updated timestamps.
- Comments and activity history.

The system must support:

- Creating issues quickly.
- Editing issue details.
- Assigning and reassigning issues.
- Changing status and priority.
- Adding and removing labels.
- Moving issues between supported projects.
- Viewing issues by team, assignee, status, and project.
- Deleting issues with appropriate authorization and safeguards.

Issue identifiers must remain stable and unique within their team.

### FR-05: Issue statuses and priorities — P0

Support these default status categories:

- Backlog
- Unstarted
- Started
- Completed
- Canceled

A team may configure its own status labels within the supported categories.

Support these priorities:

- Urgent
- High
- Medium
- Low
- No priority

The application must use status categories consistently when calculating issue and project progress.

### FR-06: Issue list and board views — P0

Users must be able to view issues in a compact list.

The list should support:

- Sorting.
- Filtering.
- Search.
- Pagination or efficient incremental loading.
- Configurable visible columns where practical.
- Quick status and priority updates.
- Navigation to issue details.

A board view grouped by status should be available for teams that prefer visual workflows.

Drag-and-drop interactions must update the underlying issue state and handle failed requests gracefully.

### FR-07: Projects — P0

Users must be able to:

- Create and edit projects.
- Set a project name and description.
- Assign a project owner.
- Associate a project with a team.
- Set project status.
- View project-associated issues.
- View progress based on associated issues.
- Review project activity.

Projects should have a clear lifecycle, with a simple default status model such as planned, in progress, completed, and canceled.

Projects can contain multiple issues. Issues may optionally belong to a project.

### FR-08: Comments and collaboration — P0

Users must be able to:

- Add comments to issues.
- Edit or delete their own comments, subject to permissions.
- View the chronological discussion on an issue.
- See relevant activity, including issue creation, status changes, priority changes, and assignment changes.

Activity entries should record the actor, action, affected resource, timestamp, and relevant change details.

The backend must enforce comment and activity access permissions.

### FR-09: Labels — P0

Users must be able to create and manage labels within their permitted scope.

Labels should support:

- Name.
- Optional color.
- Workspace or team scope.
- Association with multiple issues.

The application should prevent duplicate label names within the same defined scope where appropriate.

### FR-10: Search, filters, and sorting — P0

Users must be able to search for issues and projects.

Issue filters should include:

- Status.
- Priority.
- Assignee.
- Team.
- Project.
- Label.

Sorting should include useful fields such as creation date, update date, priority, and title.

Search results must respect workspace membership and access permissions.

### FR-11: Saved views — P1

Users should be able to save useful combinations of filters and sorting.

Examples include:

- My Open Issues.
- Unassigned Issues.
- High Priority.
- Recently Updated.

Saved views should record their owner, scope, filters, sorting, and display preferences.

Workspace-shared views may be introduced with explicit permissions. Personal views must remain private to their owner.

### FR-12: Navigation and keyboard shortcuts — P0

The application must support:

- Global search.
- Quick issue creation.
- Navigation between major sections.
- A command menu.
- Keyboard-accessible dialogs and menus.
- A keyboard shortcut reference.

Suggested defaults include `/` for search, `C` for issue creation when focus is not inside a text field, and `Esc` to close the active overlay.

Shortcuts must not interfere with normal typing or assistive technology.

### FR-13: Notifications and inbox — P1

Users should receive in-app notifications for relevant events, such as:

- Assignment to an issue.
- Mentions in comments.
- Activity on issues they are involved in.
- Relevant project updates.

Users must be able to view notifications and mark them as read.

Avoid generating unnecessary notifications for routine actions that do not concern the recipient.

Email and push notifications are not required for the first release.

### FR-14: Settings — P0/P1

Provide basic settings for:

- User profile.
- Password and session management.
- Workspace details.
- Workspace membership.
- Team details.
- Team workflow statuses.
- Theme preference.

More advanced administrative controls can be introduced later.

### FR-15: Responsive interface and accessibility — P0

The interface must support desktop, tablet, and mobile screen sizes.

Requirements include:

- Keyboard navigation.
- Visible focus states.
- Accessible labels for icon-only controls.
- Semantic markup.
- Appropriate text contrast.
- Reduced-motion support.
- Usable forms and dialogs on small screens.

## 5. Main User Workflows

### Workflow A: First-time setup

1. User registers or signs in.
2. User creates a workspace.
3. User creates a team.
4. User invites team members.
5. User creates a project or starts creating issues.
6. Team members begin tracking work.

### Workflow B: Issue lifecycle

1. User opens a team issue view.
2. User creates an issue.
3. User sets the title, status, priority, and optional assignee.
4. User adds details and labels.
5. Team members discuss the issue through comments.
6. The issue status changes as work progresses.
7. The issue is completed or canceled.

### Workflow C: Project management

1. User creates a project for a defined goal.
2. User adds or associates relevant issues.
3. Team members update issue statuses.
4. The project view summarizes its associated work.
5. The project owner reviews progress and activity.
6. The project is marked completed or canceled when appropriate.

### Workflow D: Find and organize work

1. User opens search or an issue list.
2. User applies filters and sorting.
3. User opens an issue or project.
4. User updates the relevant fields.
5. User optionally saves the view for future use.

## 6. Information Architecture

Primary application navigation:

- Inbox.
- My Issues.
- Projects.
- Teams.
- Team-specific issue views.
- Search and command menu.
- Workspace settings.
- User settings.

Avoid adding navigation sections for features outside the approved scope.

## 7. Non-Functional Requirements

### Performance

Initial targets for typical usage:

- Common API requests should aim for a p95 response time below 300 ms, excluding external dependencies and unusually expensive queries.
- The interface should remain responsive during list filtering, navigation, and editing.
- Use pagination or incremental loading for large datasets.
- Avoid unnecessary network requests and redundant renders.

These are engineering targets, not guaranteed service-level commitments.

### Security

- Hash passwords using a suitable password-hashing algorithm.
- Use secure authentication cookies.
- Enforce authorization on the server.
- Validate and sanitize user input.
- Protect against common web vulnerabilities.
- Rate-limit authentication and other sensitive endpoints.
- Keep secrets out of frontend code and source control.
- Maintain workspace-level data isolation.

### Reliability

- Handle network failures gracefully.
- Prevent duplicate issue identifiers.
- Preserve data consistency when related operations fail.
- Provide meaningful error responses.
- Log operational failures without exposing sensitive information.

### Maintainability

- Organize the application by feature and domain.
- Keep controllers, business logic, and data access separate.
- Use consistent API response formats.
- Include automated tests for critical workflows.
- Document environment variables and setup procedures.

## 8. Success Metrics

Track metrics that reflect actual product usefulness:

- Time required to create an issue.
- Time required to locate an existing issue.
- Percentage of issues with appropriate status and ownership.
- Project and issue completion activity.
- Weekly active team members.
- Frequency of failed issue updates.
- API error rate and response latency.
- User retention and continued team usage.

Establish baselines before setting numerical growth targets.

## 9. Release Plan

### Phase 1: Foundation

- Authentication.
- Workspaces and memberships.
- Teams and team membership.
- Application shell and navigation.
- Basic settings.

### Phase 2: Core issue management

- Issue creation and editing.
- Statuses and priorities.
- Assignees and labels.
- Issue list and board.
- Issue detail view.
- Comments and activity history.

### Phase 3: Project management

- Project creation and editing.
- Project-associated issues.
- Project progress.
- Project detail views.

### Phase 4: Productivity

- Search and filters.
- Sorting.
- Keyboard shortcuts and command menu.
- Saved views.
- Notifications and inbox.

### Phase 5: Hardening

- Responsive polish.
- Accessibility improvements.
- Performance optimization.
- Security review.
- Automated testing.
- Deployment and monitoring.

## 10. Acceptance Criteria

The initial release is ready when:

- Users can register, sign in, and securely access their workspace.
- Workspace data is isolated and permissions are enforced.
- Teams can create and manage issues.
- Issues support status, priority, assignee, labels, and optional project association.
- Teams can create projects and track associated issues.
- Users can comment on issues and view activity history.
- Search, filtering, and sorting work correctly.
- Main workflows are usable with a keyboard.
- The interface supports dark and light themes.
- Critical workflows have automated tests.
- Production configuration and deployment documentation exist.

**Product boundary:** Orbital's initial scope is issue management, project management, and team collaboration. Cycles, AI functionality, and GitHub integration are explicitly excluded.
