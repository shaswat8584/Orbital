import { z } from 'zod';

export function registerOrbitalTools(server, client) {
  // 1. Workspaces
  server.tool(
    'orbital_list_workspaces',
    'List all Orbital workspaces accessible to the authenticated user',
    {},
    async () => {
      try {
        const data = await client.listWorkspaces();
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_get_workspace',
    'Get details of an Orbital workspace by ID',
    {
      workspaceId: z.string().describe('The workspace ID'),
    },
    async ({ workspaceId }) => {
      try {
        const data = await client.getWorkspace(workspaceId);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_list_members',
    'List members of an Orbital workspace with their roles and user information',
    {
      workspaceId: z.string().describe('The workspace ID'),
    },
    async ({ workspaceId }) => {
      try {
        const data = await client.listWorkspaceMembers(workspaceId);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // 2. Teams
  server.tool(
    'orbital_list_teams',
    'List all teams in an Orbital workspace with their keys and workflow statuses',
    {
      workspaceId: z.string().describe('The workspace ID'),
    },
    async ({ workspaceId }) => {
      try {
        const data = await client.listTeams(workspaceId);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_get_team',
    'Get team details including members and configured workflow statuses',
    {
      teamId: z.string().describe('The team ID'),
    },
    async ({ teamId }) => {
      try {
        const data = await client.getTeam(teamId);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // 3. Projects
  server.tool(
    'orbital_list_projects',
    'List projects within an Orbital workspace with progress metrics and issue counts',
    {
      workspaceId: z.string().describe('The workspace ID'),
      status: z.enum(['planned', 'in_progress', 'completed', 'canceled']).optional().describe('Filter by project status'),
      teamId: z.string().optional().describe('Filter by associated team ID'),
    },
    async ({ workspaceId, status, teamId }) => {
      try {
        const data = await client.listProjects(workspaceId, { status, teamId });
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_get_project',
    'Get project details, description, lead, dates, and progress calculation',
    {
      projectId: z.string().describe('The project ID'),
    },
    async ({ projectId }) => {
      try {
        const data = await client.getProject(projectId);
        return {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_create_project',
    'Create a new project in an Orbital workspace',
    {
      workspaceId: z.string().describe('The workspace ID'),
      name: z.string().describe('Project title/name'),
      description: z.string().optional().describe('Markdown project description'),
      teamId: z.string().optional().describe('Optional team to associate with this project'),
      status: z.enum(['planned', 'in_progress', 'completed', 'canceled']).optional().describe('Initial project status'),
      targetDate: z.string().optional().describe('Target delivery date (ISO string e.g. 2026-12-31)'),
    },
    async ({ workspaceId, ...data }) => {
      try {
        const project = await client.createProject(workspaceId, data);
        return {
          content: [
            {
              type: 'text',
              text: `Project created successfully: "${project.name}" (ID: ${project.id})`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_update_project',
    'Update an existing project details, status, or description',
    {
      projectId: z.string().describe('The project ID to update'),
      name: z.string().optional().describe('Updated project name'),
      description: z.string().optional().describe('Updated description'),
      status: z.enum(['planned', 'in_progress', 'completed', 'canceled']).optional(),
      targetDate: z.string().optional().describe('Target delivery date (ISO string)'),
    },
    async ({ projectId, ...updates }) => {
      try {
        const project = await client.updateProject(projectId, updates);
        return {
          content: [
            {
              type: 'text',
              text: `Project updated successfully: "${project.name}" (Status: ${project.status})`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // 4. Global Search
  server.tool(
    'orbital_search',
    'Search across issues and projects in an Orbital workspace by query string',
    {
      workspaceId: z.string().describe('The workspace ID'),
      query: z.string().describe('Search query matching issue title, identifier, or project name'),
      type: z.enum(['all', 'issues', 'projects']).optional().describe('Entity type to search (default: all)'),
    },
    async ({ workspaceId, query, type }) => {
      try {
        const results = await client.search(workspaceId, query, type);
        return {
          content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // 5. Issues
  server.tool(
    'orbital_list_issues',
    'List and filter issues in an Orbital workspace',
    {
      workspaceId: z.string().describe('The workspace ID'),
      teamId: z.string().optional().describe('Filter by team ID'),
      status: z.string().optional().describe('Filter by status name (e.g. Backlog, Todo, In Progress, Done)'),
      statusCategory: z.enum(['backlog', 'unstarted', 'started', 'completed', 'canceled']).optional(),
      priority: z.enum(['urgent', 'high', 'medium', 'low', 'none']).optional(),
      assigneeId: z.string().optional().describe('User ID or "unassigned"'),
      projectId: z.string().optional().describe('Filter by project ID'),
      labelId: z.string().optional().describe('Filter by label ID'),
      q: z.string().optional().describe('Text search filter'),
      page: z.number().optional().describe('Page number (default: 1)'),
      limit: z.number().optional().describe('Issues per page (default: 50)'),
    },
    async ({ workspaceId, ...params }) => {
      try {
        const result = await client.listIssues(workspaceId, params);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_get_issue',
    'Get full issue details by UUID or human identifier (e.g. ENG-42)',
    {
      issueId: z.string().describe('The issue ID or human identifier like "ENG-42"'),
    },
    async ({ issueId }) => {
      try {
        const issue = await client.getIssue(issueId);
        return {
          content: [{ type: 'text', text: JSON.stringify(issue, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_create_issue',
    'Create a new engineering issue with automated identifier assignment (e.g. ENG-1)',
    {
      workspaceId: z.string().describe('The workspace ID'),
      teamId: z.string().describe('The team ID where the issue belongs'),
      title: z.string().describe('Issue title (concise summary)'),
      description: z
        .string()
        .optional()
        .describe(
          'Markdown description of the issue. Supports headings, bold/italics, code blocks, lists, and interactive acceptance criteria checklists ("### Acceptance Criteria\\n- [ ] Requirement")'
        ),
      status: z.string().optional().describe('Status name (must match a valid team status, defaults to team default)'),
      priority: z.enum(['urgent', 'high', 'medium', 'low', 'none']).optional().describe('Priority level'),
      assigneeId: z.string().optional().describe('User ID to assign the issue to'),
      projectId: z.string().optional().describe('Project ID if associated with a project'),
      labelIds: z.array(z.string()).optional().describe('Array of label IDs'),
      dueDate: z.string().optional().describe('Optional due date (ISO 8601 string)'),
    },
    async ({ workspaceId, ...data }) => {
      try {
        const issue = await client.createIssue(workspaceId, data);
        return {
          content: [
            {
              type: 'text',
              text: `Issue created successfully: [${issue.identifier}] "${issue.title}" (ID: ${issue.id}, Status: ${issue.status}, Priority: ${issue.priority})`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_update_issue',
    'Update an existing issue (status, priority, assignee, title, description, project, labels)',
    {
      issueId: z.string().describe('The issue ID or human identifier (e.g. ENG-42) to update'),
      title: z.string().optional(),
      description: z
        .string()
        .optional()
        .describe(
          'Updated markdown description of the issue. Supports rich formatting and "### Acceptance Criteria\\n- [ ] Task" checklist items'
        ),
      status: z.string().optional().describe('New status name (e.g. "In Progress", "Done")'),
      priority: z.enum(['urgent', 'high', 'medium', 'low', 'none']).optional(),
      assigneeId: z.string().optional().nullable().describe('New assignee user ID or null to unassign'),
      projectId: z.string().optional().nullable().describe('New project ID or null to remove from project'),
      labelIds: z.array(z.string()).optional().describe('Updated array of label IDs'),
      dueDate: z.string().optional().nullable().describe('Optional due date (ISO 8601 string) or null to clear'),
    },
    async ({ issueId, ...updates }) => {
      try {
        const issue = await client.updateIssue(issueId, updates);
        return {
          content: [
            {
              type: 'text',
              text: `Issue updated: [${issue.identifier}] "${issue.title}" (Status: ${issue.status}, Priority: ${issue.priority})`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_delete_issue',
    'Permanently delete an issue from Orbital',
    {
      issueId: z.string().describe('The issue ID or identifier to delete'),
    },
    async ({ issueId }) => {
      try {
        await client.deleteIssue(issueId);
        return {
          content: [{ type: 'text', text: `Issue ${issueId} deleted successfully.` }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // 6. Comments
  server.tool(
    'orbital_list_comments',
    'List all discussion comments on an issue',
    {
      issueId: z.string().describe('The issue ID'),
    },
    async ({ issueId }) => {
      try {
        const comments = await client.listComments(issueId);
        return {
          content: [{ type: 'text', text: JSON.stringify(comments, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_add_comment',
    'Add a new comment or update to an issue discussion',
    {
      issueId: z.string().describe('The issue ID'),
      body: z
        .string()
        .describe(
          'Markdown content of the comment. Supports rich formatting (headings, code blocks, lists, quotes) rendered directly in the issue activity timeline'
        ),
    },
    async ({ issueId, body }) => {
      try {
        const comment = await client.addComment(issueId, body);
        return {
          content: [
            {
              type: 'text',
              text: `Comment added to issue (ID: ${comment.id})`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // 7. Labels
  server.tool(
    'orbital_list_labels',
    'List available labels for a workspace and optional team',
    {
      workspaceId: z.string().describe('The workspace ID'),
      teamId: z.string().optional().describe('Optional team ID to include team-specific labels'),
    },
    async ({ workspaceId, teamId }) => {
      try {
        const labels = await client.listLabels(workspaceId, teamId);
        return {
          content: [{ type: 'text', text: JSON.stringify(labels, null, 2) }],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  server.tool(
    'orbital_create_label',
    'Create a new label in an Orbital workspace',
    {
      workspaceId: z.string().describe('The workspace ID'),
      name: z.string().describe('Label name (e.g. Bug, Feature, Refactor)'),
      color: z.string().optional().describe('Hex color code (e.g. #EF4444)'),
      teamId: z.string().optional().describe('Optional team ID if scoped to a specific team'),
    },
    async ({ workspaceId, ...data }) => {
      try {
        const label = await client.createLabel(workspaceId, data);
        return {
          content: [
            {
              type: 'text',
              text: `Label created: "${label.name}" (Color: ${label.color}, ID: ${label.id})`,
            },
          ],
        };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] };
      }
    }
  );

  // MCP Prompts
  server.prompt(
    'triage_backlog',
    'Analyze backlog issues in a workspace team and suggest priority updates',
    {
      workspaceId: z.string().describe('The workspace ID'),
      teamId: z.string().optional().describe('The team ID to triage'),
    },
    ({ workspaceId, teamId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Please fetch issues in workspace "${workspaceId}"${teamId ? ` for team "${teamId}"` : ''} that are in "Backlog" status using orbital_list_issues. Analyze their titles and descriptions, group them by theme, and recommend priority ratings (urgent, high, medium, low) and any missing labels.`,
          },
        },
      ],
    })
  );

  server.prompt(
    'summarize_project',
    'Summarize current project progress, blockers, and completed milestones',
    {
      projectId: z.string().describe('The project ID'),
    },
    ({ projectId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Please fetch project details using orbital_get_project for project ID "${projectId}". Summarize its current completion percentage, list remaining open issues, identify any urgent blockers, and recommend next steps for delivery.`,
          },
        },
      ],
    })
  );

  server.prompt(
    'draft_issue',
    'Draft a well-structured engineering issue with acceptance criteria',
    {
      featureRequest: z.string().describe('Raw user feature request or bug report'),
    },
    ({ featureRequest }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Given the following feature or bug description:\n\n"${featureRequest}"\n\nPlease formulate a concise, actionable issue title, and a markdown description tailored for Orbital's rich document editor containing:
1. Problem Statement
2. Acceptance Criteria checklist using standard markdown task syntax:
### Acceptance Criteria
- [ ] Task requirement 1
- [ ] Task requirement 2
3. Suggested priority (urgent, high, medium, low)
4. Recommended labels.
Ask the user to confirm before creating the issue via orbital_create_issue.`,
          },
        },
      ],
    })
  );
}

