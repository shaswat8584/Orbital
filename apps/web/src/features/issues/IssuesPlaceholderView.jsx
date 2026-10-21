import React from 'react';
import { ListTodo, Plus, Layers } from 'lucide-react';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';

export function IssuesPlaceholderView() {
  const { currentWorkspace } = useWorkspace();

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">Issues</h1>
          <p className="text-xs text-text-secondary mt-1">
            Track and prioritize work across teams in {currentWorkspace?.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled
            className="h-8 px-3 rounded-md bg-accent/50 text-white text-xs font-medium flex items-center gap-1.5 cursor-not-allowed opacity-60"
            title="Team and Issue creation arrives in Phase 2 & 3"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Issue (C)</span>
          </button>
        </div>
      </div>

      <div className="border border-dashed border-border rounded-lg p-12 text-center bg-surface/30">
        <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent mx-auto mb-3">
          <ListTodo className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-text-primary">No issues created yet</h3>
        <p className="text-xs text-text-muted max-w-sm mx-auto mt-1 mb-4">
          Core issue management with atomic team-based sequence numbering (e.g. ENG-101), status workflows, and board views will be unlocked in Phase 2 & Phase 3.
        </p>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-border text-xs text-text-secondary">
          <Layers className="w-3.5 h-3.5 text-accent" />
          <span>Next Milestone: Phase 2 — Teams and Status Workflows</span>
        </div>
      </div>
    </div>
  );
}

export default IssuesPlaceholderView;
