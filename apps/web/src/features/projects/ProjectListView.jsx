import React from 'react';
import {
  FolderKanban,
  Plus,
  Search,
  Calendar,
  User,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { PROJECT_STATUS_OPTIONS } from './ProjectModal.jsx';

export function ProjectListView({
  projects = [],
  loading = false,
  teams = [],
  selectedTeamId = '',
  onSelectTeamId,
  selectedStatus = '',
  onSelectStatus,
  searchQuery = '',
  onSearchChange,
  onOpenProject,
  onNewProject,
}) {
  // Filter projects client-side if needed or display provided list
  const filteredProjects = projects.filter((p) => {
    if (selectedTeamId && (p.teamId?.id || p.teamId?._id || p.teamId) !== selectedTeamId) {
      return false;
    }
    if (selectedStatus && p.status !== selectedStatus) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (p.name || '').toLowerCase().includes(q);
      const matchDesc = (p.description || '').toLowerCase().includes(q);
      if (!matchName && !matchDesc) return false;
    }
    return true;
  });

  return (
    <div className="max-w-5xl space-y-6 pb-12 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text-primary">Projects</h1>
          <p className="text-xs text-text-secondary mt-1">
            Track multi-issue initiatives, milestones, and real-time team progress.
          </p>
        </div>

        <button
          onClick={onNewProject}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent/90 transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New project</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-lg bg-surface border border-border">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects by name..."
            className="w-full h-8 pl-8 pr-3 rounded bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
        </div>

        {/* Team Filter */}
        <div className="flex items-center gap-2">
          <select
            value={selectedTeamId}
            onChange={(e) => onSelectTeamId(e.target.value)}
            className="h-8 px-2.5 rounded bg-background border border-border text-xs text-text-secondary focus:outline-none focus:border-accent"
          >
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.key})
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => onSelectStatus(e.target.value)}
            className="h-8 px-2.5 rounded bg-background border border-border text-xs text-text-secondary focus:outline-none focus:border-accent"
          >
            <option value="">All statuses</option>
            {PROJECT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Projects Grid / List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="p-5 rounded-xl bg-surface/50 border border-border animate-pulse space-y-3"
            >
              <div className="h-4 bg-surface-hover rounded w-2/3" />
              <div className="h-3 bg-surface-hover rounded w-5/6" />
              <div className="h-2 bg-surface-hover rounded w-full mt-4" />
            </div>
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-12 text-center bg-surface/30">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent mx-auto mb-3">
            <FolderKanban className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-text-primary">No projects found</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto mt-1 mb-4">
            {searchQuery || selectedTeamId || selectedStatus
              ? 'No projects match your active search filters.'
              : 'Create a project to bundle related issues into clear milestone targets.'}
          </p>
          <button
            onClick={onNewProject}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-medium hover:bg-accent/90 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create First Project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => {
            const pId = project.id || project._id;
            const stats = project.stats || {
              totalIssues: 0,
              completedIssues: 0,
              progressPercentage: 0,
            };
            const statusConfig =
              PROJECT_STATUS_OPTIONS.find((s) => s.value === project.status) || {
                label: project.status,
                color: '#8B7CFF',
              };

            return (
              <div
                key={pId}
                onClick={() => onOpenProject(pId)}
                className="group relative p-5 rounded-xl bg-surface border border-border hover:border-accent/50 transition-colors cursor-pointer flex flex-col justify-between space-y-4"
              >
                <div>
                  {/* Card Header: Title & Status */}
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-medium text-text-primary group-hover:text-accent transition-colors line-clamp-1">
                      {project.name}
                    </h3>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 capitalize"
                      style={{
                        borderColor: `${statusConfig.color}40`,
                        backgroundColor: `${statusConfig.color}15`,
                        color: statusConfig.color,
                      }}
                    >
                      {statusConfig.label}
                    </span>
                  </div>

                  {/* Description */}
                  {project.description ? (
                    <p className="text-xs text-text-muted mt-1.5 line-clamp-2 leading-relaxed">
                      {project.description}
                    </p>
                  ) : (
                    <p className="text-xs text-text-muted/60 mt-1.5">
                      No description provided
                    </p>
                  )}
                </div>

                {/* Progress Bar & Issue Counters */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text-muted flex items-center gap-1">
                      <TrendingUp className="w-3 h-3 text-accent" />
                      <span className="font-mono tabular-nums">{stats.completedIssues} of {stats.totalIssues} issues</span>
                    </span>
                    <span className="font-medium font-mono tabular-nums text-text-primary">
                      {stats.progressPercentage}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full transition-[width] duration-300 ease-out"
                      style={{ width: `${stats.progressPercentage}%` }}
                    />
                  </div>
                </div>

                {/* Footer metadata */}
                <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[11px] text-text-muted">
                  <div className="flex items-center gap-3">
                    {/* Team */}
                    <span className="px-1.5 py-0.5 rounded bg-background border border-border font-mono text-[10px] text-text-secondary">
                      {project.teamId?.key || 'Team'}
                    </span>

                    {/* Owner */}
                    {project.ownerId && (
                      <span className="flex items-center gap-1 text-text-secondary truncate max-w-[120px]">
                        <User className="w-3 h-3" />
                        <span className="truncate">{project.ownerId.name}</span>
                      </span>
                    )}

                    {/* Target Date */}
                    {project.targetDate && (
                      <span className="flex items-center gap-1 text-text-secondary">
                        <Calendar className="w-3 h-3 text-text-muted" />
                        <span className="font-mono tabular-nums">
                          {new Date(project.targetDate).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </span>
                    )}
                  </div>

                  <ArrowRight className="w-3.5 h-3.5 text-text-muted group-hover:text-accent group-hover:translate-x-0.5 transition-[color,transform]" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ProjectListView;
