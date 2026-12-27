export class OrbitalClient {
  constructor({ baseUrl = "http://localhost:5000/api/v1", apiKey }) {
    if (!apiKey) {
      throw new Error(
        "ORBITAL_API_KEY is required to initialize OrbitalClient",
      );
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.apiKey = apiKey;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
      ...options.headers,
    };

    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
        signal: options.signal ?? globalThis.AbortSignal.timeout(30000),
      });
    } catch (err) {
      throw new Error(
        `Failed to connect to Orbital API at ${this.baseUrl}: ${err.message}`,
      );
    }

    if (response.status === 204) {
      return null;
    }

    let json;
    try {
      json = await response.json();
    } catch {
      throw new Error(
        `Orbital API returned invalid JSON (Status: ${response.status})`,
      );
    }

    if (!response.ok) {
      const message =
        json.error?.message || json.message || response.statusText;
      const error = new Error(
        `Orbital API Error (${response.status}): ${message}`,
      );
      error.statusCode = response.status;
      error.details = json.error?.details || [];
      throw error;
    }

    if (json && typeof json === "object") {
      if ("data" in json) return json.data;
      if ("comment" in json) return json.comment;
      if ("label" in json) return json.label;
      if ("issue" in json) return json.issue;
      if ("project" in json) return json.project;
    }
    return json;
  }

  // Workspaces & Members
  async listWorkspaces() {
    return this.request("/workspaces");
  }

  async getWorkspace(workspaceId) {
    return this.request(`/workspaces/${encodeURIComponent(workspaceId)}`);
  }

  async listWorkspaceMembers(workspaceId) {
    return this.request(`/workspaces/${encodeURIComponent(workspaceId)}/members`);
  }

  // Teams
  async listTeams(workspaceId) {
    return this.request(`/workspaces/${encodeURIComponent(workspaceId)}/teams`);
  }

  async getTeam(teamId) {
    return this.request(`/teams/${encodeURIComponent(teamId)}`);
  }

  // Projects
  async listProjects(workspaceId, params = {}) {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.teamId) query.set("teamId", params.teamId);
    const qs = query.toString();
    return this.request(
      `/workspaces/${encodeURIComponent(workspaceId)}/projects${qs ? `?${qs}` : ""}`,
    );
  }

  async getProject(projectId) {
    return this.request(`/projects/${encodeURIComponent(projectId)}`);
  }

  async createProject(workspaceId, data) {
    const res = await this.request(`/workspaces/${encodeURIComponent(workspaceId)}/projects`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res?.project || res;
  }

  async updateProject(projectId, data) {
    const res = await this.request(`/projects/${encodeURIComponent(projectId)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res?.project || res;
  }

  // Search
  async search(workspaceId, query, type = "all") {
    return this.request(
      `/workspaces/${encodeURIComponent(workspaceId)}/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`,
    );
  }

  // Issues
  async listIssues(workspaceId, params = {}) {
    const query = new URLSearchParams();
    if (params.teamId) query.set("teamId", params.teamId);
    if (params.status) query.set("status", params.status);
    if (params.statusCategory)
      query.set("statusCategory", params.statusCategory);
    if (params.priority) query.set("priority", params.priority);
    if (params.assigneeId) query.set("assigneeId", params.assigneeId);
    if (params.projectId) query.set("projectId", params.projectId);
    if (params.labelId) query.set("labelId", params.labelId);
    if (params.q) query.set("q", params.q);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return this.request(
      `/workspaces/${encodeURIComponent(workspaceId)}/issues${qs ? `?${qs}` : ""}`,
    );
  }

  async getIssue(issueId) {
    return this.request(`/issues/${encodeURIComponent(issueId)}`);
  }

  async createIssue(workspaceId, data) {
    if (!data?.teamId) {
      throw new Error(
        "teamId is required to create an issue (use POST /teams/:teamId/issues)",
      );
    }
    const res = await this.request(`/teams/${encodeURIComponent(data.teamId)}/issues`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res?.issue || res;
  }

  async updateIssue(issueId, data) {
    const res = await this.request(`/issues/${encodeURIComponent(issueId)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return res?.issue || res;
  }

  async deleteIssue(issueId) {
    return this.request(`/issues/${encodeURIComponent(issueId)}`, {
      method: "DELETE",
    });
  }

  // Comments
  async listComments(issueId) {
    return this.request(`/issues/${encodeURIComponent(issueId)}/comments`);
  }

  async addComment(issueId, body) {
    return this.request(`/issues/${encodeURIComponent(issueId)}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
  }

  // Labels
  async listLabels(workspaceId, teamId) {
    const qs = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
    return this.request(`/workspaces/${encodeURIComponent(workspaceId)}/labels${qs}`);
  }

  async createLabel(workspaceId, data) {
    return this.request(`/workspaces/${encodeURIComponent(workspaceId)}/labels`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }
}
