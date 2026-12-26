import { api } from '../../lib/apiClient.js';

// Search and team pickers share the full workspace list. Cache only complete results.
export async function listWorkspaceProjects(workspaceId) {
  const url = `/workspaces/${workspaceId}/projects`;
  const projects = [];
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const res = await api.get(page === 1 ? url : `${url}?page=${page}`);
    const rows = Array.isArray(res) ? res : res?.projects ?? res?.data;
    if (!Array.isArray(rows)) throw new Error('Could not read the project list. Try again.');
    if (page === 1) pages = res.pagination?.totalPages ?? 1;
    projects.push(...rows);
  }
  return projects;
}
