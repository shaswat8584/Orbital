import React from 'react';
import { FolderKanban, Plus, Clock } from 'lucide-react';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

export function ProjectsPlaceholderView() {
  const { currentWorkspace } = useWorkspace();

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">Projects</h1>
          <p className="text-xs text-text-secondary mt-1">
            Group issues into initiatives and track team progress in {currentWorkspace?.name}.
          </p>
        </div>
        <div>
          <button
            disabled
            className="h-8 px-3 rounded-md bg-accent/50 text-white text-xs font-medium flex items-center gap-1.5 cursor-not-allowed opacity-60"
            title="Projects arrive in Phase 5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      <div className="border border-dashed border-border rounded-lg p-12 text-center bg-surface/30">
        <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent mx-auto mb-3">
          <FolderKanban className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-text-primary">No projects defined yet</h3>
        <p className="text-xs text-text-muted max-w-sm mx-auto mt-1 mb-4">
          Projects represent larger initiatives. Project lifecycles and completion calculations based on associated issues are scheduled for Phase 5.
        </p>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-border text-xs text-text-secondary">
          <Clock className="w-3.5 h-3.5 text-accent" />
          <span>Scheduled for Phase 5 — Project Management</span>
        </div>
      </div>
    </div>
  );
}

export default ProjectsPlaceholderView;
