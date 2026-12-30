import React from 'react';
import {
  FolderKanban,
  Plus,
  Search,
  Calendar,
  ArrowRight,
} from 'lucide-react';
import { SleepingCat } from '../../components/common/ThemeDecor.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  Status,
  StatusIndicator,
  StatusLabel,
  Pill,
  AvatarStack,
} from '../../components/kibo-ui/index.js';
import { PROJECT_STATUS_OPTIONS } from './ProjectModal.jsx';

const PROJECT_STATUS_MAP = {
  planned: { status: 'planned', label: 'Planned' },
  in_progress: { status: 'in_progress', label: 'In progress' },
  completed: { status: 'completed', label: 'Completed' },
  canceled: { status: 'canceled', label: 'Canceled' },
};

export function ProjectListView({
  projects = [],
  loading = false,
  error,
  onRetry,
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
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-accent text-on-accent text-xs font-medium hover:bg-accent/90 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New project</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-lg bg-surface border border-border">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects by name..."
            className="w-full h-8 pl-8 pr-3 rounded-md bg-background border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedTeamId}
            onChange={(e) => onSelectTeamId(e.target.value)}
            className="h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-secondary focus:outline-none focus:border-accent"
          >
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.key})
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => onSelectStatus(e.target.value)}
            className="h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-secondary focus:outline-none focus:border-accent"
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

      {/* Projects Table */}
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Project</TableHead>
            <TableHead>Team</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Lead</TableHead>
            <TableHead>Progress</TableHead>
            <TableHead>Target</TableHead>
            <TableHead className="w-8" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            [1, 2, 3, 4].map((n) => (
              <TableRow key={n} className="hover:bg-transparent">
                <TableCell colSpan={7}>
                  <div className="h-4 bg-surface-hover rounded w-2/3 animate-pulse" />
                </TableCell>
              </TableRow>
            ))
          ) : error ? (
            <TableEmpty colSpan={7}>
              <div className="flex items-center justify-center gap-3">
                <span role="alert">{error}</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded border border-border px-3 py-1 text-xs text-text-primary transition-colors duration-150 ease-out hover:bg-surface-hover"
                >
                  Retry
                </button>
              </div>
            </TableEmpty>
          ) : filteredProjects.length === 0 ? (
            <TableEmpty colSpan={7}>
              <div className="flex flex-col items-center">
                <SleepingCat />
                <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent mb-3">
                  <FolderKanban className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-text-primary">No projects found</h3>
                <p className="text-xs text-text-muted max-w-sm mt-1 mb-4">
                  {searchQuery || selectedTeamId || selectedStatus
                    ? 'No projects match your active search filters.'
                    : 'Create a project to bundle related issues into clear milestone targets.'}
                </p>
                <button
                  onClick={onNewProject}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-accent text-on-accent text-xs font-medium hover:bg-accent/90 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create first project</span>
                </button>
              </div>
            </TableEmpty>
          ) : (
            filteredProjects.map((project) => {
              const pId = project.id || project._id;
              const stats = project.stats || {
                totalIssues: 0,
                completedIssues: 0,
                progressPercentage: 0,
              };
              const statusMeta = PROJECT_STATUS_MAP[project.status] || {
                status: 'unstarted',
                label: project.status,
              };

              return (
                <TableRow
                  key={pId}
                  onClick={() => onOpenProject(pId)}
                  className="group cursor-pointer"
                >
                  <TableCell className="min-w-[220px] max-w-[340px]">
                    <div className="font-medium text-text-primary group-hover:text-accent transition-colors truncate">
                      {project.name}
                    </div>
                    {project.description ? (
                      <div className="text-[11px] text-text-muted truncate mt-0.5">
                        {project.description}
                      </div>
                    ) : (
                      <div className="text-[11px] text-text-muted/60 truncate mt-0.5">
                        No description provided
                      </div>
                    )}
                  </TableCell>

                  <TableCell>
                    <Pill className="font-mono tabular-nums text-[11px] bg-background">
                      {project.teamId?.key || 'Team'}
                    </Pill>
                  </TableCell>

                  <TableCell>
                    <Status status={statusMeta.status}>
                      <StatusIndicator />
                      <StatusLabel>{statusMeta.label}</StatusLabel>
                    </Status>
                  </TableCell>

                  <TableCell>
                    {project.ownerId ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarStack items={[project.ownerId]} size="sm" />
                        <span className="text-text-secondary truncate max-w-[120px]">
                          {project.ownerId.name}
                        </span>
                      </div>
                    ) : (
                      <span className="text-text-muted">Unassigned</span>
                    )}
                  </TableCell>

                  <TableCell className="min-w-[180px]">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono tabular-nums text-text-muted">
                          {stats.completedIssues} of {stats.totalIssues} issues
                        </span>
                        <Pill className="px-1.5 py-0 font-mono tabular-nums text-[11px] bg-background">
                          {stats.progressPercentage}%
                        </Pill>
                      </div>
                      <div className="theme-progress h-1 w-full bg-background rounded-full overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full transition-[width] duration-300 ease-out"
                          style={{ width: `${stats.progressPercentage}%` }}
                        />
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    {project.targetDate ? (
                      <span className="inline-flex items-center gap-1.5 text-text-secondary font-mono tabular-nums text-[11px]">
                        <Calendar className="w-3.5 h-3.5 text-text-muted" />
                        {new Date(project.targetDate).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    ) : (
                      <span className="text-text-muted font-mono tabular-nums">—</span>
                    )}
                  </TableCell>

                  <TableCell className="text-right">
                    <ArrowRight className="w-3.5 h-3.5 text-text-muted group-hover:text-accent transition-colors inline-block" />
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export default ProjectListView;
