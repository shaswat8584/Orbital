import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  Settings,
  Workflow,
  Plus,
  Loader2,
  Check,
  Trash2,
  Shield,
  UserPlus,
  ListTodo,
  AlertTriangle,
  X,
} from 'lucide-react';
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
import { api } from '../../lib/apiClient.js';
import { assignableMembers, canManageTeam } from '../../lib/access.js';
import { useTeam } from './TeamContext.jsx';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { IssuesMainView } from '../issues/IssuesMainView.jsx';
import { useParams, useNavigate } from 'react-router-dom';

export function TeamDetailView() {
  const { workspaceSlug, teamKey, teamId } = useParams();
  const { teams, currentTeam, selectTeam, loading, error, fetchTeams } = useTeam();
  const navigate = useNavigate();
  const param = teamKey || teamId;
  const target = teams.find((team) => team.key?.toUpperCase() === param?.toUpperCase() || team.id === param);

  useEffect(() => {
    if (!loading && !error && target && target.id !== currentTeam?.id) selectTeam(target);
  }, [loading, error, target, currentTeam?.id, selectTeam]);

  if (loading || (!error && target && target.id !== currentTeam?.id)) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-12 text-xs text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-accent" />
        Loading team
      </div>
    );
  }
  if (error || !target) {
    return (
      <div role="alert" className="space-y-3 p-8 text-center text-xs text-text-secondary">
        <p>{error ? 'Could not load teams. Try again.' : 'Team not found. Choose a team in this workspace.'}</p>
        <button
          type="button"
          onClick={() => error ? fetchTeams({ forceRefresh: true }) : navigate(`/${workspaceSlug}/teams`)}
          className="h-8 rounded-md border border-border px-3 text-text-primary transition-colors duration-150 ease-out hover:bg-surface-hover"
        >
          {error ? 'Retry' : 'View teams'}
        </button>
      </div>
    );
  }
  return <TeamDetails key={target.id} />;
}

function TeamDetails() {
  const { workspaceSlug, teamKey, teamId, tab } = useParams();
  const navigate = useNavigate();
  const { teams, currentTeam, refreshCurrentTeam, deleteTeam } = useTeam();
  const { currentWorkspace } = useWorkspace();
  const canManage = canManageTeam(currentWorkspace, currentTeam);
  const resolvedTeamParam = teamKey || teamId;
  const activeTab = tab === 'all' ? 'issues' : (tab || 'issues'); // 'issues' | 'overview' | 'statuses' | 'members' | 'settings'
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Team members state
  const [members, setMembers] = useState([]);
  const [workspaceMembers, setWorkspaceMembers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState('member');
  const [membersLoading, setMembersLoading] = useState(false);

  // Statuses state
  const [statuses, setStatuses] = useState([]);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusSuccess, setStatusSuccess] = useState(false);

  // Settings state
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);

  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Initialize data when team changes
  useEffect(() => {
    if (currentTeam) {
      setTeamName(currentTeam.name);
      setTeamDesc(currentTeam.description || '');
      setStatuses(currentTeam.statuses ? [...currentTeam.statuses] : []);
    }
  }, [currentTeam]);

  // Load team members and workspace members
  const loadMembers = useCallback(async () => {
    if (!currentTeam?.id || !currentWorkspace?.id) return;
    setMembersLoading(true);
    try {
      const [teamMems, wsMems] = await Promise.all([
        api.get(`/teams/${currentTeam.id}/members`),
        api.get(`/workspaces/${currentWorkspace.id}/members`),
      ]);
      if (!mountedRef.current) return;
      setMembers(Array.isArray(teamMems) ? teamMems : teamMems?.data || []);
      setWorkspaceMembers(Array.isArray(wsMems) ? wsMems : wsMems?.data || []);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setMembersLoading(false);
    }
  }, [currentTeam?.id, currentWorkspace?.id]);

  useEffect(() => {
    if (activeTab === 'members') {
      loadMembers();
    }
  }, [activeTab, loadMembers]);

  // Handle Add Member
  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setError(null);
    try {
      await api.post(`/teams/${currentTeam.id}/members`, {
        userId: selectedUserId,
        role: selectedRole,
      });
      setSelectedUserId('');
      await loadMembers();
      await refreshCurrentTeam();
    } catch (err) {
      setError(err.message || 'Failed to add member to team');
    }
  };

  // Handle Remove Member
  const handleRemoveMember = async (userId) => {
    if (!window.confirm('Are you sure you want to remove this member from the team?')) return;
    try {
      await api.delete(`/teams/${currentTeam.id}/members/${userId}`);
      await loadMembers();
      await refreshCurrentTeam();
    } catch (err) {
      setError(err.message || 'Failed to remove member');
    }
  };

  // Handle Save Statuses
  const handleSaveStatuses = async (e) => {
    e.preventDefault();
    setStatusSaving(true);
    setError(null);
    setStatusSuccess(false);
    try {
      await api.patch(`/teams/${currentTeam.id}/statuses`, {
        statuses: statuses.map((s, idx) => ({
          id: s.id || s._id,
          name: s.name.trim(),
          category: s.category,
          position: idx,
        })),
      });
      setStatusSuccess(true);
      await refreshCurrentTeam();
      setTimeout(() => setStatusSuccess(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update statuses');
    } finally {
      setStatusSaving(false);
    }
  };

  // Handle Save Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    setSettingsSaving(true);
    setError(null);
    setSettingsSuccess(false);
    try {
      await api.patch(`/teams/${currentTeam.id}`, {
        name: teamName.trim(),
        description: teamDesc.trim(),
      });
      setSettingsSuccess(true);
      await refreshCurrentTeam();
      setTimeout(() => setSettingsSuccess(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update team');
    } finally {
      setSettingsSaving(false);
    }
  };

  // Filter out workspace members already in the team
  const availableUsers = assignableMembers(workspaceMembers).filter(
    (wm) => wm.user && !members.some((tm) => tm.user?.id === wm.user.id)
  );

  return (
    <div className="max-w-4xl space-y-6">
      {/* Team Header Banner */}
      <div className="bg-surface border border-border rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Pill className="font-mono tabular-nums text-xs bg-background text-text-primary">
                {currentTeam.key}
              </Pill>
              <h1 className="text-xl font-medium tracking-tight text-text-primary">
                {currentTeam.name}
              </h1>
            </div>
            <p className="text-xs text-text-secondary">
              {currentTeam.description || 'No description provided.'}
            </p>
          </div>

          <Pill className="text-xs bg-surface-hover px-3 py-1">
            <Users className="w-3.5 h-3.5 text-text-muted" />
            <span className="font-mono tabular-nums">{currentTeam.memberCount || members.length}</span>
            <span>team members</span>
          </Pill>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 mt-6 border-b border-border -mb-6 -mx-6 px-6">
          <button
            onClick={() => {
              const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
              const tKey = currentTeam?.key || resolvedTeamParam || 'team';
              navigate(`/${wsSlug}/team/${tKey}/all`);
            }}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'issues'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <ListTodo className="w-3.5 h-3.5" />
            <span>Issues</span>
          </button>

          <button
            onClick={() => {
              const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
              const tKey = currentTeam?.key || resolvedTeamParam || 'team';
              navigate(`/${wsSlug}/team/${tKey}/overview`);
            }}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'overview'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>

          <button
            onClick={() => {
              const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
              const tKey = currentTeam?.key || resolvedTeamParam || 'team';
              navigate(`/${wsSlug}/team/${tKey}/statuses`);
            }}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'statuses'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <Workflow className="w-3.5 h-3.5" />
            <span>Workflow statuses</span>
          </button>

          <button
            onClick={() => {
              const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
              const tKey = currentTeam?.key || resolvedTeamParam || 'team';
              navigate(`/${wsSlug}/team/${tKey}/members`);
            }}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'members'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Team members</span>
          </button>

          <button
            onClick={() => {
              const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
              const tKey = currentTeam?.key || resolvedTeamParam || 'team';
              navigate(`/${wsSlug}/team/${tKey}/settings`);
            }}
            className={`flex items-center gap-2 py-2.5 px-3 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'settings'
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Team settings</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-danger/10 border border-danger/20 text-xs text-danger">
          {error}
        </div>
      )}

      {/* Tab 0: Team Issues */}
      {activeTab === 'issues' && (
        <div className="pt-2">
          <IssuesMainView scope="team" teamId={currentTeam?.id || resolvedTeamParam} />
        </div>
      )}

      {/* Tab: Team Overview */}
      {activeTab === 'overview' && (
        <div className="bg-surface border border-border rounded-lg p-6 space-y-6">
          <div>
            <h2 className="text-sm font-medium text-text-primary">Team overview</h2>
            <p className="text-xs text-text-muted mt-1">
              {currentTeam?.description || 'No description provided for this team.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-background/50 border border-border space-y-1">
              <span className="text-xs font-medium text-text-muted">Team key</span>
              <p className="text-lg font-mono font-medium text-accent tabular-nums">{currentTeam?.key || '---'}</p>
            </div>
            <div className="p-4 rounded-lg bg-background/50 border border-border space-y-1">
              <span className="text-xs font-medium text-text-muted">Members</span>
              <p className="text-lg font-medium font-mono tabular-nums text-text-primary">{members.length || currentTeam?.memberCount || 0}</p>
            </div>
            <div className="p-4 rounded-lg bg-background/50 border border-border space-y-1">
              <span className="text-xs font-medium text-text-muted">Workflow phases</span>
              <p className="text-lg font-medium font-mono tabular-nums text-text-primary">{statuses.length || 5}</p>
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              onClick={() => {
                const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
                const tKey = currentTeam?.key || resolvedTeamParam || 'team';
                navigate(`/${wsSlug}/team/${tKey}/all`);
              }}
              className="h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-2 transition-colors"
            >
              <ListTodo className="w-3.5 h-3.5" />
              <span>View team issues</span>
            </button>
            <button
              onClick={() => {
                const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
                const tKey = currentTeam?.key || resolvedTeamParam || 'team';
                navigate(`/${wsSlug}/team/${tKey}/members`);
              }}
              className="h-8 px-3 rounded-md border border-border bg-background hover:bg-surface-hover text-text-primary text-xs font-medium flex items-center gap-2 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{canManage ? 'Manage members' : 'View members'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 1: Workflow Statuses */}
      {activeTab === 'statuses' && (
        <div className="bg-surface border border-border rounded-lg p-6 space-y-4">
          <div>
            <h2 className="text-sm font-medium text-text-primary">Workflow status configuration</h2>
            <p className="text-xs text-text-muted mt-0.5">
              {canManage
                ? 'Customize the status names for each lifecycle phase. All 5 standard categories are preserved for issue tracking.'
                : 'Only a team lead or a workspace admin can change these statuses.'}
            </p>
          </div>

          {statusSuccess && (
            <div className="p-2.5 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              <span>Workflow statuses updated successfully.</span>
            </div>
          )}

          <form onSubmit={handleSaveStatuses} className="space-y-3">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Category</TableHead>
                  <TableHead>Display name</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statuses.map((status, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <Status status={status.category || 'unstarted'}>
                        <StatusIndicator />
                        <StatusLabel className="font-mono text-[11px]">{status.category}</StatusLabel>
                      </Status>
                    </TableCell>
                    <TableCell>
                      <input
                        type="text"
                        required
                        disabled={!canManage}
                        value={status.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStatuses((prev) =>
                            prev.map((s, i) => (i === index ? { ...s, name: val } : s))
                          );
                        }}
                        className="w-full max-w-xs h-8 px-2.5 rounded-md bg-background border border-border text-xs text-text-primary disabled:opacity-60 focus:outline-none focus:border-accent"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {canManage && <div className="pt-2">
              <button
                type="submit"
                disabled={statusSaving}
                className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {statusSaving ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Saving statuses...</span>
                  </>
                ) : (
                  <span>Save workflow statuses</span>
                )}
              </button>
            </div>}
          </form>
        </div>
      )}

      {/* Tab 2: Team Members */}
      {activeTab === 'members' && (
        <div className="space-y-6">
          {/* Add member box */}
          {canManage && <div className="bg-surface border border-border rounded-lg p-5">
            <div className="flex items-center gap-2 mb-3">
              <UserPlus className="w-4 h-4 text-accent" />
              <h2 className="text-sm font-medium text-text-primary">Add member to team</h2>
            </div>

            <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1 h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">Select workspace colleague...</option>
                {availableUsers.map((wm) => (
                  <option key={wm.user?.id} value={wm.user?.id}>
                    {wm.user?.name} ({wm.user?.email})
                  </option>
                ))}
              </select>

              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="h-9 px-3 rounded-md bg-background border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="member">Team member</option>
                <option value="lead">Team lead</option>
              </select>

              <button
                type="submit"
                disabled={!selectedUserId}
                className="h-9 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add to team</span>
              </button>
            </form>
          </div>}

          {/* Members list */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
              <span>Assigned team members</span>
              <Pill className="font-mono tabular-nums text-[11px] bg-surface">
                {members.length}
              </Pill>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {membersLoading ? (
                  <TableEmpty colSpan={3}>
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-accent" />
                      <span>Loading team members...</span>
                    </div>
                  </TableEmpty>
                ) : members.length === 0 ? (
                  <TableEmpty colSpan={3}>No members in this team yet.</TableEmpty>
                ) : (
                  members.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <AvatarStack items={[member.user || { name: 'User' }]} size="md" />
                          <div>
                            <div className="text-xs font-medium text-text-primary">
                              {member.user?.name}
                            </div>
                            <div className="text-[11px] text-text-muted">{member.user?.email}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Pill className="capitalize bg-background">
                          <Shield className="w-3 h-3 text-text-muted" />
                          <span>{member.role}</span>
                        </Pill>
                      </TableCell>
                      <TableCell className="text-right">
                        {canManage && <button
                          onClick={() => handleRemoveMember(member.user?.id)}
                          className="p-1 rounded text-text-muted hover:text-danger hover:bg-danger/10 transition-colors inline-flex"
                          title="Remove member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Tab 3: Team Settings */}
      {activeTab === 'settings' && (
        <div className="bg-surface border border-border rounded-lg p-6 space-y-4">
          <div>
            <h2 className="text-sm font-medium text-text-primary">Team settings</h2>
            <p className="text-xs text-text-muted mt-0.5">
              {canManage
                ? 'Update team title and description.'
                : 'Only a team lead or a workspace admin can change these settings.'}
            </p>
          </div>

          {settingsSuccess && (
            <div className="p-2.5 rounded-md bg-success/10 border border-success/20 text-xs text-success flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              <span>Team settings updated successfully.</span>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Team identifier key
              </label>
              <input
                type="text"
                disabled
                value={currentTeam.key}
                className="w-full h-9 px-3 rounded-md bg-surface-hover border border-border text-xs text-text-muted font-mono select-none"
              />
              <p className="text-[11px] text-text-muted mt-1">
                Team keys are immutable to protect issue sequence identifiers.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Team name
              </label>
              <input
                type="text"
                required
                disabled={!canManage}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                className="w-full h-9 px-3 rounded-md bg-background border border-border text-sm text-text-primary disabled:opacity-60 focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                disabled={!canManage}
                value={teamDesc}
                onChange={(e) => setTeamDesc(e.target.value)}
                className="w-full p-2.5 rounded-md bg-background border border-border text-xs text-text-primary disabled:opacity-60 focus:outline-none focus:border-accent resize-none"
              />
            </div>

            {canManage && <div className="pt-2">
              <button
                type="submit"
                disabled={settingsSaving}
                className="h-8 px-4 rounded-md bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {settingsSaving ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save changes</span>
                )}
              </button>
            </div>}
          </form>

          {/* Team Danger Zone */}
          {canManage && <div className="pt-6 mt-6 border-t border-border">
            <div className="flex items-center gap-2 mb-2 text-danger">
              <AlertTriangle className="w-4 h-4" />
              <h3 className="text-xs font-medium">Danger zone</h3>
            </div>
            <p className="text-[11px] text-text-muted mb-3">
              Close open issues and move or delete projects first. Deleting the team also removes its closed issues and labels.
            </p>
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              className="h-8 px-3 rounded-md bg-danger/10 hover:bg-danger/20 border border-danger/20 text-danger text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete team</span>
            </button>
          </div>}
        </div>
      )}

      {/* Delete Team Confirmation Modal */}
      {isDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="bg-surface border border-danger/30 rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2 text-danger">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <h3 className="text-sm font-medium text-text-primary">Delete team</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteOpen(false)}
                className="text-text-muted hover:text-text-primary p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Are you sure you want to delete <strong className="text-text-primary">{currentTeam?.name}</strong> <span className="font-mono tabular-nums">({currentTeam?.key})</span>? This action is permanent and cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsDeleteOpen(false)}
                className="h-8 px-3 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    const wsSlug = workspaceSlug || currentWorkspace?.slug || 'workspace';
                    const remaining = teams.filter((t) => t.id !== currentTeam.id);
                    await deleteTeam(currentTeam.id);
                    setIsDeleteOpen(false);
                    if (remaining.length > 0) {
                      navigate(`/${wsSlug}/team/${remaining[0].key}/all`);
                    } else {
                      navigate(`/${wsSlug}/issues`);
                    }
                  } catch (err) {
                    setIsDeleteOpen(false);
                    setError(err.message || 'Failed to delete team');
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="h-8 px-4 rounded-md bg-danger hover:bg-danger/90 text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete team</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default TeamDetailView;
