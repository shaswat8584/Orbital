import React, { useState } from 'react';
import { Users, Plus, ArrowRight } from 'lucide-react';
import { useTeam } from './TeamContext.jsx';
import { TeamCreateModal } from './TeamCreateModal.jsx';

export function TeamsListView({ onSelectTeam }) {
  const { teams, selectTeam } = useTeam();
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">Teams</h1>
          <p className="text-xs text-text-secondary mt-1">
            Organize work, manage issue prefixes, and configure independent status workflows.
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New team</span>
        </button>
      </div>

      {teams.length === 0 ? (
        <div className="border border-dashed border-border rounded-lg p-12 text-center bg-surface/30">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent mx-auto mb-3">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-text-primary">No teams in this workspace</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto mt-1 mb-4">
            Teams let you group members, define issue keys (e.g. ENG), and set up custom workflow statuses.
          </p>
          <button
            onClick={() => setModalOpen(true)}
            className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create your first team</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {teams.map((team) => (
            <div
              key={team.id}
              onClick={() => {
                selectTeam(team);
                if (onSelectTeam) onSelectTeam(team);
              }}
              className="bg-surface border border-border rounded-lg p-5 hover:border-accent/40 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="px-2 py-0.5 rounded border border-border bg-background text-text-primary font-mono text-xs font-medium tabular-nums">
                    {team.key}
                  </span>
                  <span className="text-xs text-text-muted flex items-center gap-1">
                    <Users className="w-3 h-3 text-text-muted" />
                    <span className="font-mono tabular-nums">{team.memberCount || 1} members</span>
                  </span>
                </div>

                <h3 className="text-sm font-medium text-text-primary group-hover:text-accent transition-colors">
                  {team.name}
                </h3>
                <p className="text-xs text-text-muted mt-1 line-clamp-2">
                  {team.description || 'No description provided.'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
                <span>View team & statuses</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          ))}
        </div>
      )}

      <TeamCreateModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}

export default TeamsListView;
