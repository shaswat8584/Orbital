# Orbital — Design System & UI Guidelines

**Document:** `design.md`  
**Product:** Orbital  
**Version:** 1.0  
**Platform:** Web application  
**Frontend:** React + Vite + JavaScript  
**Styling:** Tailwind CSS  
**UI direction:** Minimal, dark-first, keyboard-first, productivity-focused

---

## 1. Design Vision

Orbital should feel like a fast, focused workspace for software development teams.

The design takes inspiration from Linear's approach to productivity software: minimal visual noise, compact information density, excellent typography, subtle borders, keyboard shortcuts, and carefully considered interactions.

Orbital must have its own visual identity. Do not copy Linear's logo, proprietary assets, exact branding, or distinctive illustrations.

### Design principles

1. **Content first:** Issues, projects, and decisions receive the most visual attention.
2. **Minimal chrome:** Navigation and controls should be visible without overwhelming the workspace.
3. **Fast interactions:** Common actions should require as few clicks as practical.
4. **Information density:** Show useful information without excessive padding or oversized cards.
5. **Consistent behavior:** Similar actions should look and behave consistently.
6. **Subtle feedback:** Prefer understated hover states, transitions, and status indicators.
7. **Keyboard accessibility:** Important workflows should work without a mouse.
8. **Functional minimalism:** Avoid decorative elements that do not improve usability.

---

## 2. Visual Identity

### Brand personality

Orbital should feel:

- Precise
- Calm
- Technical
- Modern
- Professional
- Focused

Avoid excessive gradients, glassmorphism, glowing elements, oversized typography, and unnecessary animations.

### Logo and branding

Use a simple orbital-inspired geometric mark paired with the wordmark `Orbital`.

The mark may use a small circle with an orbiting dot or a restrained geometric symbol. It must remain recognizable at small sizes.

The logo should work in:

- Sidebar workspace header
- Login and registration screens
- Browser favicon
- Loading states
- Application metadata

Do not use a large logo in the main application shell.

---

## 3. Color System

Use a dark theme by default. Colors should be neutral, with a restrained accent color reserved for primary actions and interactive states.

Define all colors as reusable design tokens rather than scattering arbitrary color values across components.

### Dark theme

| Token            | Suggested value | Purpose                           |
| ---------------- | --------------- | --------------------------------- |
| `background`     | `#101113`       | Application background            |
| `surface`        | `#17181B`       | Sidebar and elevated surfaces     |
| `surface-hover`  | `#202126`       | Hovered rows and controls         |
| `surface-active` | `#292B31`       | Selected rows and navigation      |
| `border`         | `#2A2C32`       | Subtle dividers and outlines      |
| `text-primary`   | `#EDEEF0`       | Main content                      |
| `text-secondary` | `#A0A3AB`       | Supporting information            |
| `text-muted`     | `#737782`       | Timestamps and secondary metadata |
| `accent`         | `#8B7CFF`       | Primary actions and focus accents |
| `accent-hover`   | `#9A8DFF`       | Hovered accent controls           |
| `danger`         | `#F07178`       | Destructive actions and errors    |
| `success`        | `#4CC38A`       | Completed states                  |
| `warning`        | `#E9B567`       | Warnings and attention states     |

These values are initial design tokens, not immutable requirements.

### Light theme

Support a light theme using the same semantic token names.

| Token            | Suggested value |
| ---------------- | --------------- |
| `background`     | `#F8F8FA`       |
| `surface`        | `#FFFFFF`       |
| `surface-hover`  | `#F0F0F3`       |
| `surface-active` | `#E8E8EE`       |
| `border`         | `#E4E4E9`       |
| `text-primary`   | `#222329`       |
| `text-secondary` | `#656772`       |
| `text-muted`     | `#858792`       |
| `accent`         | `#6D5CE7`       |
| `accent-hover`   | `#5E4ED4`       |

Use semantic tokens so components do not need separate styling logic for every theme.

### Color usage rules

- Most of the application should use neutral colors.
- Use the accent color primarily for primary actions, selected interactive elements, and focus indicators.
- Use semantic colors for status indicators, but pair them with readable text or icons.
- Do not use bright colored backgrounds for entire issue rows.
- Ensure sufficient contrast for text and interactive controls.

---

## 4. Typography

Use **Inter** as the primary typeface, with a system sans-serif fallback.

Keep typography compact and consistent. The interface should resemble a professional desktop productivity tool rather than a marketing website.

### Type scale

| Element            |    Size |  Weight |
| ------------------ | ------: | ------: |
| Main page heading  | 20–24px |     600 |
| Section heading    | 15–16px |     600 |
| Body text          | 13–14px |     400 |
| Issue title        | 13–14px | 450–500 |
| Secondary metadata |    12px |     400 |
| Small labels       | 11–12px |     500 |
| Dialog title       | 16–18px |     600 |

Use line heights appropriate to the content. Avoid oversized headings inside the main application.

Reserve large typography for public-facing landing pages, if one is introduced later.

---

## 5. Spacing, Borders, and Shape

Use a consistent spacing scale based on 4px increments.

| Token     | Value |
| --------- | ----: |
| `space-1` |   4px |
| `space-2` |   8px |
| `space-3` |  12px |
| `space-4` |  16px |
| `space-5` |  20px |
| `space-6` |  24px |
| `space-8` |  32px |

### Border radius

- Small controls: 4–6px
- Inputs and standard buttons: 6px
- Dropdowns and popovers: 8px
- Dialogs: 10–12px
- Avatars: fully rounded

Avoid giving every element a pill shape.

### Borders and shadows

- Prefer thin borders over shadows for separating interface regions.
- Use subtle shadows for dialogs, command menus, and floating popovers.
- Avoid persistent shadows on list rows and navigation items.
- Separate content using spacing and borders rather than nested cards everywhere.

---

## 6. Application Layout

The authenticated application uses a three-part layout:

1. Left navigation sidebar
2. Main content area
3. Optional contextual detail panel or issue detail overlay

### Desktop layout

```text
┌─────────────────────────────────────────────────────────────┐
│ Sidebar                 │ Main content                      │
│                         │                                   │
│ Orbital                 │ Breadcrumbs / page actions        │
│ Workspace selector      │ Page title                        │
│                         │                                   │
│ Search                  │ Filters / view controls            │
│ Inbox                   │                                   │
│ My issues               │ Issue list / board / project view  │
│                         │                                   │
│ WORKSPACE               │                                   │
│  Overview               │                                   │
│  Projects               │                                   │
│  Issues                 │                                   │
│                         │                                   │
│ TEAMS                   │                                   │
│  Engineering            │                                   │
│  Design                 │                                   │
│                         │                                   │
│ Settings                │                                   │
│ User profile            │                                   │
└─────────────────────────────────────────────────────────────┘
```

### Sidebar

- Target width: approximately 240px.
- Allow the sidebar to collapse to an icon rail.
- Persist the user's sidebar preference.
- Use compact navigation rows with subtle selected states.
- Keep workspace and team navigation grouped.
- Show counts only when they provide useful information.
- Keep settings and user profile near the bottom.

### Main content

- Use the remaining available width.
- Avoid unnecessary maximum-width constraints on issue tables and boards.
- Keep page headings, filters, and content aligned consistently.
- Allow long lists to scroll independently when appropriate.
- Use contextual panels or overlays for issue details rather than forcing full-page navigation for every issue interaction.

### Responsive behavior

**Desktop:** Persistent sidebar and full issue table.

**Tablet:** Collapsible sidebar and reduced secondary metadata.

**Mobile:** Drawer navigation, stacked filters, touch-friendly actions, and simplified issue details.

The mobile layout must remain usable without relying on hover interactions.

---

## 7. Navigation and Information Architecture

The primary navigation should include:

- Inbox
- My Issues
- Projects
- Issues or team-specific issue views
- Teams
- Workspace Settings
- User Settings

Team-specific views may include:

- All Issues
- Board
- Active projects

Avoid creating a separate top-level navigation item for every feature.

### Navigation behavior

- Clicking a navigation item changes the main view.
- Selected navigation items use a subtle surface background and stronger text.
- Breadcrumbs appear when they improve orientation.
- Preserve useful filters and sorting when navigating back to a list.
- Use URL parameters for shareable filters and views.

---

## 8. Issue Management UI

Issues are the core of Orbital. Their layout should prioritize scanning, editing, and navigation.

### Issue list

Use a compact table or aligned list rather than large cards by default.

Recommended columns:

1. Issue identifier
2. Issue title
3. Status
4. Priority
5. Assignee
6. Project
7. Updated date

Allow users to configure visible columns where practical.

### Issue row

Each row should:

- Have a compact height of approximately 40–44px.
- Display the identifier in muted text.
- Keep the issue title visually prominent.
- Use small icons for status and priority.
- Show assignee avatars without unnecessary labels.
- Reveal secondary actions on hover or keyboard focus.
- Support selecting the row to open issue details.

Long titles should truncate gracefully without hiding the identifier.

### Issue detail

Use a large contextual panel or dedicated route with:

- Issue identifier and editable title
- Description editor
- Status selector
- Priority selector
- Assignee selector
- Labels
- Project association
- Due date, if configured
- Comments and activity history

The issue detail interface should distinguish editable fields from descriptive content without excessive borders.

### Issue creation

Provide a quick-create dialog accessible from a visible button and keyboard shortcut.

Minimum fields:

- Title
- Team
- Status
- Priority

Additional fields can be available without making the initial form overwhelming.

After creation, show subtle confirmation and make the new issue accessible immediately.

---

## 9. Project Management UI

Projects represent larger goals or bodies of work.

### Project overview

Include:

- Project name and description
- Project status
- Project owner
- Associated team
- Progress summary
- Related issues
- Activity history

### Project list

Display projects in a compact list with:

- Name
- Status
- Owner
- Team
- Issue progress
- Last updated date

Use cards only where they provide meaningful benefits, such as a dashboard overview.

### Project detail

Use tabs or segmented navigation for:

- Overview
- Issues
- Activity

Do not add unnecessary tabs for features that do not exist.

Project progress must be calculated consistently from the project's associated issues. Clearly define which issue statuses count as completed.

---

## 10. Statuses and Priorities

### Statuses

Support a configurable workflow with categories:

- Backlog
- Unstarted
- Started
- Completed
- Canceled

Status labels should be accompanied by compact icons or indicators.

Use subdued colors rather than bright full-row backgrounds.

### Priorities

Support:

- Urgent
- High
- Medium
- Low
- No priority

Use recognizable icons and consistent colors. Always provide accessible labels or tooltips so priority is not communicated by color alone.

---

## 11. Search, Filters, and Views

Search should be available from the application shell and accessible using a keyboard shortcut.

### Search interface

- Open in a centered command-style overlay.
- Include an input that receives focus immediately.
- Show results grouped by type where useful.
- Support keyboard navigation.
- Display useful empty and loading states.

### Filters

Allow filtering by:

- Status
- Priority
- Assignee
- Team
- Project
- Label

Display active filters as compact chips.

Users should be able to clear individual filters or reset all filters.

### Saved views

Allow users to save useful filter and sorting combinations.

Examples:

- My Open Issues
- High Priority
- Unassigned Issues
- Recently Updated

Saved views should have clear names and predictable access permissions.

---

## 12. Keyboard-First Interaction

Keyboard support is a core product behavior, not a decorative feature.

Implement shortcuts incrementally and ensure they do not conflict with normal text editing.

Suggested shortcuts:

| Shortcut      | Action                                             |
| ------------- | -------------------------------------------------- |
| `C`           | Create issue when focus is not inside a text input |
| `/`           | Focus search                                       |
| `G`, then `I` | Navigate to issues                                 |
| `G`, then `P` | Navigate to projects                               |
| `Esc`         | Close the active dialog or overlay                 |
| `?`           | Open keyboard shortcuts help                       |

These shortcuts are proposed defaults. Implement only shortcuts that can be handled reliably.

### Command menu

The command menu should support:

- Navigation
- Issue creation
- Opening projects
- Changing views
- Accessing settings

Use a searchable overlay with a clear active item and keyboard navigation.

Every keyboard-accessible action must also remain discoverable through the normal UI.

---

## 13. Components and Interaction Patterns

Build reusable components for:

- Buttons
- Icon buttons
- Inputs
- Select menus
- Dialogs
- Popovers
- Tooltips
- Avatars
- Badges
- Status indicators
- Priority indicators
- Issue rows
- Issue detail panels
- Filter chips
- Tabs
- Toast notifications
- Command menu
- Empty states
- Skeleton loaders

### Interaction states

Every interactive component must define:

- Default
- Hover
- Focus-visible
- Active
- Disabled
- Loading, where applicable

### Motion

Use short, restrained transitions, generally around 120–180ms.

Use motion for:

- Dialog opening and closing
- Popover transitions
- Sidebar collapse
- Drag-and-drop feedback
- Small state changes

Avoid unnecessary animations, parallax, bouncing elements, or long transitions.

Respect the user's reduced-motion preference.

---

## 14. Forms and Feedback

Forms should be compact, predictable, and keyboard-accessible.

- Use clear labels and helpful placeholders.
- Validate input on the server even when client-side validation exists.
- Display errors next to the relevant field.
- Preserve entered data when recoverable errors occur.
- Disable duplicate submissions while a request is in progress.
- Show toast notifications for meaningful success or failure states.

Use confirmation dialogs for destructive operations such as deleting a project or removing a team member.

Do not show a toast for every minor field update.

---

## 15. Empty, Loading, and Error States

Every data-driven page must account for:

### Empty state

Explain what is missing and offer a relevant action.

Example:

"No issues yet."

"Create an issue to start tracking work for this team."

### Loading state

Use skeleton rows or placeholders that resemble the final layout.

Avoid replacing the entire interface with a large spinner when only part of the page is loading.

### Error state

- Explain that the requested content could not be loaded.
- Offer retry when appropriate.
- Preserve the user's existing input.
- Avoid exposing stack traces or internal server errors.

### Optimistic updates

Use optimistic UI only when the action can be rolled back reliably. On failure, restore the previous state and provide clear feedback.

---

## 16. Accessibility

Target WCAG 2.2 AA where practical.

Requirements:

- Full keyboard navigation
- Visible focus indicators
- Semantic HTML
- Accessible dialog focus management
- Labels for icon-only controls
- Sufficient contrast
- Screen-reader announcements for important dynamic updates
- No color-only status communication
- Reduced-motion support
- Touch targets appropriate for mobile devices

Do not remove browser focus outlines without replacing them with an equally visible treatment.

---

## 17. Frontend Implementation Guidelines

Use the following stack:

- React
- Vite
- JavaScript with JSX
- Tailwind CSS
- Lucide React
- React Router
- TanStack Query
- React Hook Form where appropriate
- Zod for runtime validation where useful

**Do not use TypeScript.**

### Component organization

Organize components by feature instead of putting the entire application into a single shared components directory.

Suggested structure:

```text
src/
├── app/
│   ├── App.jsx
│   ├── router.jsx
│   └── providers.jsx
├── components/
│   ├── ui/
│   └── layout/
├── features/
│   ├── auth/
│   ├── workspace/
│   ├── teams/
│   ├── issues/
│   ├── projects/
│   ├── comments/
│   ├── search/
│   ├── notifications/
│   └── settings/
├── hooks/
├── lib/
├── services/
├── styles/
│   └── globals.css
└── main.jsx
```

Adapt the structure as the application grows; do not create unnecessary abstraction layers.

### Styling conventions

- Define theme tokens centrally.
- Prefer Tailwind utility classes for normal component styling.
- Extract repeated patterns into reusable components.
- Avoid arbitrary colors when semantic tokens exist.
- Avoid excessive custom CSS.
- Use consistent naming and predictable component APIs.
- Do not introduce a second UI component library without a clear reason.

### State management

- TanStack Query: server data and cache.
- React state: local component state.
- URL search parameters: shareable filters and sorting.
- Zustand: only if shared client-side UI state genuinely requires it.

The server remains the source of truth for persisted application data.

---

## 18. Design Constraints

Do not introduce the following into the initial product:

- Cycles or sprint planning
- AI-assisted workflows
- GitHub integration or pull request tracking
- Decorative dashboards with meaningless charts
- Excessive gradients or glassmorphism
- Large cards for every issue
- Excessive modal nesting
- Unnecessary confirmation dialogs
- Features that have no defined user workflow

Keep the application focused on issues, projects, and team collaboration.

---

## 19. Definition of Design Completion

A screen is ready when:

- Its layout follows the shared design tokens.
- It works in dark and light themes.
- Its loading, empty, and error states exist.
- Keyboard and focus behavior are correct.
- Common actions are discoverable.
- It remains usable at desktop, tablet, and mobile sizes.
- Its components are reusable where repetition justifies reuse.
- It does not introduce features outside the approved product scope.
- It feels compact, responsive, and consistent with Orbital's productivity-first identity.

---

## 20. Final Design Direction

Orbital should be **Linear-inspired, not a Linear clone**.

Prioritize the qualities that make a productivity interface effective: speed, clarity, compact lists, predictable interactions, keyboard navigation, and minimal visual noise.

The result should feel like a polished tool that software teams can use throughout the day without fighting the interface.

**Core principle:** The interface should stay out of the way of the work.
