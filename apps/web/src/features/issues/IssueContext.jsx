import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

const IssueContext = createContext(null);
const EMPTY_LIST = [];
const CACHE_MAX_ENTRIES = 25;
const CACHE_TTL_MS = 30_000;

export function issueTeamId(issue) {
  return issue?.teamId?.id || issue?.teamId?._id || issue?.teamId || issue?.team?.id;
}

export function IssueProvider({ children, routeTeamKey, routeScope = 'all' }) {
  const { currentWorkspace } = useWorkspace();
  const { teams = EMPTY_LIST, currentTeam } = useTeam();
  const { user } = useAuth();

  const [rows, setIssues] = useState([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'board'
  const [activeIssue, setActiveIssue] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Filters
  const [selectedTeam, setTeamFilter] = useState('');
  const teamFilter = routeTeamKey
    ? teams.find((t) => t.id === routeTeamKey || t.key?.toUpperCase() === routeTeamKey.toUpperCase())?.id || ''
    : selectedTeam;
  const waitingForTeam = Boolean(routeTeamKey && !teamFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const effectiveAssigneeFilter = routeScope === 'my-issues' ? (user?.id || '') : assigneeFilter;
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
  const [paginationState, setPagination] = useState({ total: 0, page: 1, limit: 50, totalPages: 1 });
  const requestIdRef = useRef(0);
  const prevWorkspaceIdRef = useRef(currentWorkspace?.id);
  const cacheRef = useRef(new Map());

  const queryKey = useMemo(() => JSON.stringify([
    currentWorkspace?.id || '',
    teamFilter || '',
    searchQuery || '',
    priorityFilter || '',
    statusFilter || '',
    effectiveAssigneeFilter || '',
    labelFilter || '',
    page,
    limit,
  ]), [currentWorkspace?.id, teamFilter, searchQuery, priorityFilter, statusFilter, effectiveAssigneeFilter, labelFilter, page, limit]);

  const cached = cacheRef.current.get(queryKey);
  const issues = loadedKey === queryKey ? rows : (cached ? cached.rows : EMPTY_LIST);
  const pagination = loadedKey === queryKey
    ? paginationState
    : (cached ? cached.pagination : { total: 0, page, limit, totalPages: 1 });
  const isRefreshing = Boolean(loading && issues.length > 0);

  const setCacheEntry = useCallback((key, entry) => {
    const cache = cacheRef.current;
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(key, entry);
  }, []);

  // Clear stale issues, cache, and filters immediately when switching workspaces
  useEffect(() => {
    const nextWsId = currentWorkspace?.id;
    if (prevWorkspaceIdRef.current !== nextWsId) {
      prevWorkspaceIdRef.current = nextWsId;
      requestIdRef.current += 1;
      cacheRef.current.clear();
      setLoadedKey('');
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
  }, [currentWorkspace?.id, teamFilter, searchQuery, priorityFilter, statusFilter, effectiveAssigneeFilter, labelFilter]);

  const fetchIssues = useCallback(async (options = {}) => {
    const force = Boolean(options?.force);
    const requestId = ++requestIdRef.current;
    setLoadError(null);
    if (!currentWorkspace?.id || waitingForTeam) {
      setLoadedKey('');
      setIssues([]);
      setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      setLoading(false);
      return;
    }

    const cachedEntry = cacheRef.current.get(queryKey);
    if (!force && cachedEntry && Date.now() - cachedEntry.fetchedAt < CACHE_TTL_MS) {
      setLoadedKey(queryKey);
      setIssues(cachedEntry.rows);
      setPagination(cachedEntry.pagination);
      setLoading(false);
      return;
    }

    if (!force && cachedEntry) {
      setLoadedKey(queryKey);
      setIssues(cachedEntry.rows);
      setPagination(cachedEntry.pagination);
    }

    setLoading(true);
    try {
      if (teamFilter && !teams.some((t) => t.id === teamFilter)) {
        throw new Error('Team unavailable');
      }
      const endpoint = teamFilter
        ? `/teams/${teamFilter}/issues`
        : `/workspaces/${currentWorkspace.id}/issues`;

      const params = new window.URLSearchParams();
      if (searchQuery) params.append('q', searchQuery);
      if (priorityFilter) params.append('priority', priorityFilter);
      if (statusFilter) params.append('status', statusFilter);
      if (effectiveAssigneeFilter) params.append('assigneeId', effectiveAssigneeFilter);
      if (labelFilter) params.append('labelId', labelFilter);
      params.append('page', String(page));
      params.append('limit', String(limit));

      const url = `${endpoint}?${params.toString()}`;
      const res = await api.get(url);
      if (requestId !== requestIdRef.current) return;
      const list = Array.isArray(res) ? res : res?.data;
      if (!Array.isArray(list)) throw new Error('Invalid issue list');
      if (teamFilter && list.some((issue) => issueTeamId(issue) !== teamFilter)) {
        throw new Error('Unexpected team in issue list');
      }
      const nextPagination = res?.pagination || {
        total: list.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(list.length / limit)),
      };
      setCacheEntry(queryKey, {
        rows: list,
        pagination: nextPagination,
        fetchedAt: Date.now(),
      });
      setLoadedKey(queryKey);
      setIssues(list);
      setPagination(nextPagination);
    } catch {
      if (requestId !== requestIdRef.current) return;
      setLoadError('Could not load issues. Check your connection and try again.');
      setLoadedKey('');
      setIssues([]);
      setPagination({ total: 0, page, limit, totalPages: 1 });
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentWorkspace?.id, teams, teamFilter, waitingForTeam, searchQuery, priorityFilter, statusFilter, effectiveAssigneeFilter, labelFilter, page, limit, queryKey, setCacheEntry]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  // Only the API knows whether a new or changed issue matches the active filters.
  const hasFilters = Boolean(searchQuery || priorityFilter || statusFilter || effectiveAssigneeFilter || labelFilter);
  const refreshRef = useRef(null);
  useEffect(() => {
    refreshRef.current = hasFilters ? fetchIssues : null;
  }, [hasFilters, fetchIssues]);

  const createIssue = useCallback(async (issueData) => {
    const targetTeamId = issueData.teamId || teamFilter || currentTeam?.id;
    if (!targetTeamId) throw new Error('A team must be selected to create an issue');

    const res = await api.post(`/teams/${targetTeamId}/issues`, issueData);
    const newIssue = res?.issue || res?.data?.issue || res;
    cacheRef.current.clear();
    if (hasFilters) {
      fetchIssues({ force: true });
    } else if (!teamFilter || targetTeamId === teamFilter) {
      setIssues((prev) => [newIssue, ...prev]);
    }
    return newIssue;
  }, [teamFilter, currentTeam?.id, hasFilters, fetchIssues]);

  const pendingUpdates = useRef(new Map());
  const updateIssue = useCallback(async (issueId, updates) => {
    // Each PATCH returns a full issue. Serialize writes only within that issue.
    const previous = pendingUpdates.current.get(issueId);
    const save = async () => {
      const res = await api.patch(`/issues/${issueId}`, updates);
      const updated = res?.issue || res?.data?.issue || res;
      cacheRef.current.clear();
      setIssues((prev) => prev.map((i) => ((i.id || i._id) === issueId ? updated : i)));
      setActiveIssue((prev) => ((prev?.id || prev?._id) === issueId ? updated : prev));
      // The filters may have changed while the request was running.
      refreshRef.current?.({ force: true });
      return updated;
    };
    const request = previous ? previous.then(save, save) : save();
    pendingUpdates.current.set(issueId, request);
    try {
      return await request;
    } finally {
      if (pendingUpdates.current.get(issueId) === request) pendingUpdates.current.delete(issueId);
    }
  }, []);

  const deleteIssue = useCallback(async (issueId) => {
    await api.delete(`/issues/${issueId}`);
    cacheRef.current.clear();
    setIssues((prev) => prev.filter((i) => (i.id || i._id) !== issueId));
    setActiveIssue((prev) => ((prev?.id || prev?._id) === issueId ? null : prev));
  }, []);

  const value = useMemo(() => ({
    issues,
    loading,
    isRefreshing,
    loadError,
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
    assigneeFilter: effectiveAssigneeFilter,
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
    isRefreshing,
    loadError,
    viewMode,
    activeIssue,
    createModalOpen,
    searchQuery,
    teamFilter,
    priorityFilter,
    statusFilter,
    effectiveAssigneeFilter,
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
