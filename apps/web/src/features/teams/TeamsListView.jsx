import React, { useState } from 'react';
import { Users, Plus, ArrowRight, Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableEmpty,
  Pill,
} from '../../components/kibo-ui/index.js';
import { useTeam } from './TeamContext.jsx';
import { TeamCreateModal } from './TeamCreateModal.jsx';

export function TeamsListView({ onSelectTeam }) {
  const {
    teams = [],
    loading = false,
    error = null,
    teamsReady,
    fetchTeams,
    selectTeam,
  } = useTeam();
  const [modalOpen, setModalOpen] = useState(false);

  const isReady = teamsReady !== undefined ? teamsReady : !loading && !error;
  const showLoading = loading || (!isReady && !error);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text-primary">Teams</h1>
          <p className="text-xs text-text-secondary mt-1">
            Organize work, manage issue prefixes, and configure independent status workflows.
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New team</span>
        </button>
      </div>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Key</TableHead>
            <TableHead>Team</TableHead>
            <TableHead>Members</TableHead>
            <TableHead className="w-8" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {showLoading && teams.length === 0 ? (
            <TableEmpty colSpan={4}>
              <div className="flex flex-col items-center gap-2 py-4">
                <Loader2 className="w-5 h-5 animate-spin text-accent" />
                <span className="text-xs text-text-muted">Loading teams</span>
              </div>
            </TableEmpty>
          ) : error && teams.length === 0 ? (
            <TableEmpty colSpan={4}>
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-danger mb-3">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-text-primary">Unable to load teams</h3>
                <p className="text-xs text-text-muted max-w-sm mt-1 mb-4">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => fetchTeams?.({ forceRefresh: true })}
                  className="h-8 px-3 rounded-md bg-surface hover:bg-surface-hover border border-border text-text-primary text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            </TableEmpty>
          ) : isReady && teams.length === 0 ? (
            <TableEmpty colSpan={4}>
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-accent mb-3">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-text-primary">No teams in this workspace</h3>
                <p className="text-xs text-text-muted max-w-sm mt-1 mb-4">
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
            </TableEmpty>
          ) : (
            teams.map((team) => (
              <TableRow
                key={team.id}
                onClick={() => {
                  selectTeam(team);
                  if (onSelectTeam) onSelectTeam(team);
                }}
                className="group cursor-pointer"
              >
                <TableCell className="w-20">
                  <Pill className="font-mono tabular-nums text-[11px] bg-background text-text-primary">
                    {team.key}
                  </Pill>
                </TableCell>
                <TableCell>
                  <div className="font-medium text-text-primary group-hover:text-accent transition-colors">
                    {team.name}
                  </div>
                  <div className="text-[11px] text-text-muted truncate max-w-md mt-0.5">
                    {team.description || 'No description provided.'}
                  </div>
                </TableCell>
                <TableCell>
                  <Pill className="font-mono tabular-nums text-[11px] bg-background">
                    <Users className="w-3 h-3 text-text-muted" />
                    <span>{team.memberCount || 1} members</span>
                  </Pill>
                </TableCell>
                <TableCell className="text-right">
                  <ArrowRight className="w-3.5 h-3.5 text-text-muted group-hover:text-accent transition-colors inline-block" />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <TeamCreateModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}

export default TeamsListView;
