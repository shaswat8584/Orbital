import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/apiClient.js';
import { useWorkspace } from '../workspace/WorkspaceContext.jsx';
import { useTeam } from '../teams/TeamContext.jsx';

const IssueContext = createContext(null);

export function IssueProvider({ children }) {
  const { currentWorkspace } = useWorkspace();
  const { currentTeam } = useTeam();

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

  const fetchIssues = useCallback(async () => {
    if (!currentWorkspace?.id) {
      setIssues([]);
      return;
    }

    setLoading(true);
    try {
      const endpoint = teamFilter
        ? `/teams/${teamFilter}/issues`
        : `/workspaces/${currentWorkspace.id}/issues`;

      const params = new window.URLSearchParams();
      if (searchQuery) params.append('q', searchQuery);
      if (priorityFilter) params.append('priority', priorityFilter);
      if (statusFilter) params.append('status', statusFilter);
      if (assigneeFilter) params.append('assigneeId', assigneeFilter);
      if (labelFilter) params.append('labelId', labelFilter);

      const url = params.toString() ? `${endpoint}?${params.toString()}` : endpoint;
      const res = await api.get(url);
      setIssues(Array.isArray(res) ? res : res?.data || []);
    } catch (err) {
      console.error('Failed to fetch issues:', err);
      setIssues([]);
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace?.id, teamFilter, searchQuery, priorityFilter, statusFilter, assigneeFilter, labelFilter]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const createIssue = async (issueData) => {
    const targetTeamId = issueData.teamId || teamFilter || currentTeam?.id;
    if (!targetTeamId) throw new Error('A team must be selected to create an issue');

    const res = await api.post(`/teams/${targetTeamId}/issues`, issueData);
    const newIssue = res?.issue || res?.data?.issue || res;
    setIssues((prev) => [newIssue, ...prev]);
    return newIssue;
  };

  const updateIssue = async (issueId, updates) => {
    const res = await api.patch(`/issues/${issueId}`, updates);
    const updated = res?.issue || res?.data?.issue || res;
    setIssues((prev) => prev.map((i) => ((i.id || i._id) === issueId ? updated : i)));
    if ((activeIssue?.id || activeIssue?._id) === issueId) {
      setActiveIssue(updated);
    }
    return updated;
  };

  const deleteIssue = async (issueId) => {
    await api.delete(`/issues/${issueId}`);
    setIssues((prev) => prev.filter((i) => (i.id || i._id) !== issueId));
    if ((activeIssue?.id || activeIssue?._id) === issueId) {
      setActiveIssue(null);
    }
  };

  return (
    <IssueContext.Provider
      value={{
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
        fetchIssues,
        createIssue,
        updateIssue,
        deleteIssue,
      }}
    >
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
