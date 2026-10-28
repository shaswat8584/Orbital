import { Issue } from '../issues/issue.model.js';
import { Project } from '../projects/project.model.js';

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function performWorkspaceSearch({ workspaceId, query, type = 'all', limit = 20 }) {
  const safeRegex = new RegExp(escapeRegex(query.trim()), 'i');
  const results = { issues: [], projects: [] };

  const shouldSearchIssues = type === 'all' || type === 'issues';
  const shouldSearchProjects = type === 'all' || type === 'projects';

  const issueQuery = {
    workspaceId,
    $or: [
      { identifier: safeRegex },
      { title: safeRegex },
      { description: safeRegex },
    ],
  };

  const projectQuery = {
    workspaceId,
    $or: [
      { name: safeRegex },
      { description: safeRegex },
    ],
  };

  const [matchedIssues, matchedProjects] = await Promise.all([
    shouldSearchIssues
      ? Issue.find(issueQuery)
          .limit(limit)
          .sort('-updatedAt')
          .populate('teamId', 'name key')
          .populate('assigneeId', 'name email avatarUrl')
          .populate('projectId', 'name status')
          .populate('labelIds', 'name color')
      : Promise.resolve([]),
    shouldSearchProjects
      ? Project.find(projectQuery)
          .limit(limit)
          .sort('-updatedAt')
          .populate('teamId', 'name key')
          .populate('ownerId', 'name email avatarUrl')
      : Promise.resolve([]),
  ]);

  if (shouldSearchIssues) {
    results.issues = matchedIssues.map((i) => i.toJSON());
  }

  if (shouldSearchProjects) {
    results.projects = matchedProjects.map((p) => p.toJSON());
  }

  return results;
}
