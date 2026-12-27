import prisma from '../../database/prisma.js';
import { serialize } from '../../database/utils.js';
import { getVisibleTeamIds, optionalTeamWhere, teamWhere } from '../../access/teamAccess.js';

export async function performWorkspaceSearch({ workspaceId, userId, query, type = 'all', limit = 20 }) {
  const searchTerm = query.trim();
  const teamIds = await getVisibleTeamIds({ workspaceId, userId });
  const results = { issues: [], projects: [] };

  const shouldSearchIssues = type === 'all' || type === 'issues';
  const shouldSearchProjects = type === 'all' || type === 'projects';

  const [matchedIssues, matchedProjects] = await Promise.all([
    shouldSearchIssues
      ? prisma.issue.findMany({
          where: {
            workspaceId,
            AND: [teamWhere(teamIds)],
            OR: [
              { identifier: { contains: searchTerm, mode: 'insensitive' } },
              { title: { contains: searchTerm, mode: 'insensitive' } },
              { description: { contains: searchTerm, mode: 'insensitive' } },
            ],
          },
          take: limit,
          orderBy: { updatedAt: 'desc' },
          include: {
            team: { select: { id: true, name: true, key: true } },
            assignee: { select: { id: true, name: true, email: true, avatarUrl: true } },
            project: { select: { id: true, name: true, status: true } },
            labels: { select: { id: true, name: true, color: true } },
          },
        })
      : Promise.resolve([]),
    shouldSearchProjects
      ? prisma.project.findMany({
          where: {
            workspaceId,
            AND: [optionalTeamWhere(teamIds)],
            OR: [
              { name: { contains: searchTerm, mode: 'insensitive' } },
              { description: { contains: searchTerm, mode: 'insensitive' } },
            ],
          },
          take: limit,
          orderBy: { updatedAt: 'desc' },
          include: {
            team: { select: { id: true, name: true, key: true } },
            owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  if (shouldSearchIssues) {
    results.issues = matchedIssues.map((issue) => {
      const s = serialize(issue);
      if (s.assignee && !s.assigneeId) s.assigneeId = s.assignee;
      if (s.team && !s.teamId) s.teamId = s.team;
      if (s.project && !s.projectId) s.projectId = s.project;
      if (s.labels && !s.labelIds) s.labelIds = s.labels;
      return s;
    });
  }

  if (shouldSearchProjects) {
    results.projects = matchedProjects.map((project) => {
      const s = serialize(project);
      if (s.team && !s.teamId) s.teamId = s.team;
      if (s.owner && !s.ownerId) s.ownerId = s.owner;
      return s;
    });
  }

  return results;
}
