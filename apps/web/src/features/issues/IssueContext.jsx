import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';

const IssueContext = createContext(null);
const EMPTY_TEAMS = [];

export function IssueProvider({ children }) {
  const { currentWorkspace } = useWorkspace();
  const { teams = EMPTY_TEAMS, currentTeam } = useTeam();

  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'board'
  const [activeIssue, setActiveIssue] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Filters
  const [teamFilter, setTeamFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [labelFilter, setLabelFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimitState] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem('orbital-issues-page-size'));
      return Number.isInteger(saved) && saved >= 1 && saved <= 100 ? saved : 50;
    } catch {
      return 50;
    }
  });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 50, totalPages: 1 });
  const requestIdRef = useRef(0);
  const prevWorkspaceIdRef = useRef(currentWorkspace?.id);

  // Clear stale issues and filters immediately when switching workspaces
  useEffect(() => {
    const nextWsId = currentWorkspace?.id;
    if (prevWorkspaceIdRef.current !== nextWsId) {
      prevWorkspaceIdRef.current = nextWsId;
      requestIdRef.current += 1;
      setIssues([]);
      setActiveIssue(null);
      setTeamFilter('');
      setSearchQuery('');
      setPriorityFilter('');
      setStatusFilter('');
      setAssigneeFilter('');
      setLabelFilter('');
      setPage(1);
      setPagination((p) => ({ total: 0, page: 1, limit: p.limit, totalPages: 1 }));
    }
  }, [currentWorkspace?.id]);

  const setLimit = useCallback((nextLimit) => {
    const parsed = Math.max(1, Math.min(100, Number(nextLimit) || 50));
    setLimitState(parsed);
    setPage(1);
    try {
      window.localStorage.setItem('orbital-issues-page-size', String(parsed));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  // Reset to page 1 when workspace or filters change
  useEffect(() => {
    setPage(1);
  }, [currentWorkspace?.id, teamFilter, searchQuery, priorityFilter, statusFilter, assigneeFilter, labelFilter]);

  const fetchIssues = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (!currentWorkspace?.id) {
      setIssues([]);
      setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const validTeamFilter =
        teamFilter && teams.some((t) => t.id === teamFilter)
          ? teamFilter
          : '';
      const endpoint = validTeamFilter
        ? `/teams/${validTeamFilter}/issues`
        : `/workspaces/${currentWorkspace.id}/issues`;

      const params = new window.URLSearchParams();
      if (searchQuery) params.append('q', searchQuery);
      if (priorityFilter) params.append('priority', priorityFilter);
      if (statusFilter) params.append('status', statusFilter);
      if (assigneeFilter) params.append('assigneeId', assigneeFilter);
      if (labelFilter) params.append('labelId', labelFilter);
      params.append('page', String(page));
      params.append('limit', String(limit));

      const url = `${endpoint}?${params.toString()}`;
      const res = await api.get(url);
      if (requestId !== requestIdRef.current) return;
      const list = Array.isArray(res) ? res : res?.data || [];
      setIssues(list);
      setPagination(
        res?.pagination || {
          total: list.length,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(list.length / limit)),
        }
      );
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error('Failed to fetch issues:', err);
      setIssues([]);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentWorkspace?.id, teams, teamFilter, searchQuery, priorityFilter, statusFilter, assigneeFilter, labelFilter, page, limit]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const createIssue = useCallback(async (issueData) => {
    const targetTeamId = issueData.teamId || teamFilter || currentTeam?.id;
    if (!targetTeamId) throw new Error('A team must be selected to create an issue');

    const res = await api.post(`/teams/${targetTeamId}/issues`, issueData);
    const newIssue = res?.issue || res?.data?.issue || res;
    setIssues((prev) => [newIssue, ...prev]);
    return newIssue;
  }, [teamFilter, currentTeam?.id]);

  const updateIssue = useCallback(async (issueId, updates) => {
    const res = await api.patch(`/issues/${issueId}`, updates);
    const updated = res?.issue || res?.data?.issue || res;
    setIssues((prev) => prev.map((i) => ((i.id || i._id) === issueId ? updated : i)));
    setActiveIssue((prev) => ((prev?.id || prev?._id) === issueId ? updated : prev));
    return updated;
  }, []);

  const deleteIssue = useCallback(async (issueId) => {
    await api.delete(`/issues/${issueId}`);
    setIssues((prev) => prev.filter((i) => (i.id || i._id) !== issueId));
    setActiveIssue((prev) => ((prev?.id || prev?._id) === issueId ? null : prev));
  }, []);

  const value = useMemo(() => ({
    issues,
    loading,
    viewMode,
    setViewMode,
    activeIssue,
    setActiveIssue,
    createModalOpen,
    setCreateModalOpen,
    searchQuery,
    setSearchQuery,
    teamFilter,
    setTeamFilter,
    priorityFilter,
    setPriorityFilter,
    statusFilter,
    setStatusFilter,
    assigneeFilter,
    setAssigneeFilter,
    labelFilter,
    setLabelFilter,
    page,
    setPage,
    limit,
    setLimit,
    pagination,
    fetchIssues,
    createIssue,
    updateIssue,
    deleteIssue,
  }), [
    issues,
    loading,
    viewMode,
    activeIssue,
    createModalOpen,
    searchQuery,
    teamFilter,
    priorityFilter,
    statusFilter,
    assigneeFilter,
    labelFilter,
    page,
    limit,
    setLimit,
    pagination,
    fetchIssues,
    createIssue,
    updateIssue,
    deleteIssue,
  ]);

  return (
    <IssueContext.Provider value={value}>
      {children}
    </IssueContext.Provider>
  );
}

export function useIssues() {
  const context = useContext(IssueContext);
  if (!context) {
    throw new Error('useIssues must be used within an IssueProvider');
  }
  return context;
}
