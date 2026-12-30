import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, Columns3, List, LogOut, Plus, Search, X } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { IssueRow } from '../../components/IssueRow.jsx';
import { IssuesBoard } from '../../components/IssuesBoard.jsx';
import { PickerSheet } from '../../components/PickerSheet.jsx';
import { PixelSprite } from '../../components/PixelSprite.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import {
  DEFAULT_COLUMNS,
  idOf,
  PRIORITY_META,
  PRIORITY_OPTIONS,
  statusesForTeam,
} from '../../lib/issues.js';
import { minTouchTarget, numericText, radii, spacing, useTheme } from '../../lib/theme.js';

const PAGE_LIMIT = 25;

function initialsFor(label) {
  return String(label || 'O')
    .trim()
    .slice(0, 2)
    .toUpperCase();
}

function buildIssuesQuery({ teamId, status, priority, assigneeId, q, page }) {
  const params = new URLSearchParams();
  if (teamId) params.set('teamId', String(teamId));
  if (status) params.set('status', String(status));
  if (priority) params.set('priority', String(priority));
  if (assigneeId) params.set('assigneeId', String(assigneeId));
  if (q) params.set('q', q);
  params.set('page', String(page));
  params.set('limit', String(PAGE_LIMIT));
  params.set('sort', '-updatedAt');
  return params.toString();
}

function dedupeIssues(existing, incoming) {
  const seen = new Set();
  const merged = [];
  for (const item of existing) {
    const key = idOf(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  for (const item of incoming) {
    const key = idOf(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

export default function IssuesListScreen() {
  const { colors, isSky, isRetro, fonts } = useTheme();
  const styles = useMemo(() => createStyles(colors, isSky, isRetro, fonts), [colors, isSky, isRetro, fonts]);
  const router = useRouter();
  const { user, apiClient, signOut } = useAuth();
  const {
    workspaces,
    workspaceId,
    workspace,
    teams,
    loadingWorkspaces,
    fetchError,
    retry,
    switchWorkspace,
  } = useWorkspace();

  const [scope, setScope] = useState('my'); // 'my' | 'all'
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'board'
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState(null);
  const [statusFilter, setStatusFilter] = useState(null);
  const [priorityFilter, setPriorityFilter] = useState(null);

  const [issues, setIssues] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);

  const [activePicker, setActivePicker] = useState(null); // 'workspace' | 'team' | 'status' | 'priority' | null

  const generationRef = useRef(0);
  const appendingRef = useRef(false);
  const abortRef = useRef(null);
  const hasMountedFocusRef = useRef(false);

  // Debounce search input by 300ms before querying the API.
  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Reset team-scoped filters when switching workspace.
  useEffect(() => {
    setTeamFilter(null);
    setStatusFilter(null);
    setIssues([]);
    setPage(1);
    setTotalPages(1);
    setTotalCount(0);
    setError(null);
    setLoadMoreError(null);
  }, [workspaceId]);

  const teamMap = useMemo(() => {
    const map = new Map();
    for (const team of teams) {
      const id = idOf(team);
      if (id) map.set(id, team);
    }
    return map;
  }, [teams]);

  const selectedTeam = teamFilter ? teamMap.get(String(teamFilter)) ?? null : null;

  const statusOptions = useMemo(() => {
    const list = selectedTeam ? statusesForTeam(selectedTeam) : DEFAULT_COLUMNS;
    return list.map((item) => ({
      value: item.name,
      label: item.name,
      color: item.color,
    }));
  }, [selectedTeam]);

  const priorityOptions = useMemo(
    () =>
      PRIORITY_OPTIONS.map((opt) => {
        if (typeof opt === 'string') {
          return { value: opt, label: PRIORITY_META[opt]?.label || opt };
        }
        return {
          value: opt.value ?? opt.id,
          label: opt.label ?? PRIORITY_META[opt.value]?.label ?? String(opt.value),
        };
      }),
    []
  );

  const teamOptions = useMemo(
    () =>
      teams.map((team) => ({
        value: idOf(team),
        label: team.key ? `${team.key} · ${team.name}` : team.name || 'Team',
      })),
    [teams]
  );

  const workspaceOptions = useMemo(
    () =>
      workspaces.map((ws) => ({
        value: idOf(ws),
        label: ws.name || 'Workspace',
      })),
    [workspaces]
  );

  const fetchPage = useCallback(
    async (targetPage, { mode = 'load' } = {}) => {
      if (!workspaceId) return;

      if (mode === 'append') {
        if (appendingRef.current) return;
        appendingRef.current = true;
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        generationRef.current += 1;
        appendingRef.current = false;
        setLoadingMore(false);
        if (abortRef.current) {
          abortRef.current.abort();
        }
        const controller = new AbortController();
        abortRef.current = controller;

        if (mode === 'refresh') {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError(null);
        setLoadMoreError(null);
      }

      const gen = generationRef.current;
      const signal = abortRef.current?.signal;
      const assigneeId = scope === 'my' ? user?.id : null;
      const qs = buildIssuesQuery({
        teamId: teamFilter,
        status: statusFilter,
        priority: priorityFilter,
        assigneeId,
        q: debouncedQuery,
        page: targetPage,
      });

      try {
        const envelope = await apiClient.requestEnvelope(
          `/workspaces/${encodeURIComponent(workspaceId)}/issues?${qs}`,
          { signal }
        );

        if (gen !== generationRef.current) return;

        const rows = Array.isArray(envelope?.data) ? envelope.data : [];
        const pagination = envelope?.pagination ?? {};
        const nextPage = Number(pagination.page) || targetPage;
        const nextTotalPages = Number(pagination.totalPages) || 1;
        const nextTotal = Number(pagination.total);

        setPage(nextPage);
        setTotalPages(Math.max(1, nextTotalPages));
        if (Number.isFinite(nextTotal)) {
          setTotalCount(nextTotal);
        }

        if (mode === 'append') {
          setIssues((prev) => dedupeIssues(prev, rows));
        } else {
          setIssues(dedupeIssues([], rows));
        }
      } catch (err) {
        if (err?.code === 'ABORTED' || gen !== generationRef.current) return;
        const message = err?.message || 'Unable to load issues. Check your connection and retry.';
        if (mode === 'append') {
          setLoadMoreError(message);
        } else {
          setError(message);
        }
      } finally {
        if (gen === generationRef.current) {
          if (mode === 'append') {
            appendingRef.current = false;
            setLoadingMore(false);
          } else {
            setLoading(false);
            setRefreshing(false);
          }
        }
      }
    },
    [apiClient, debouncedQuery, priorityFilter, scope, statusFilter, teamFilter, user?.id, workspaceId]
  );

  const fetchPageRef = useRef(fetchPage);
  const workspaceIdRef = useRef(workspaceId);
  useEffect(() => {
    fetchPageRef.current = fetchPage;
    workspaceIdRef.current = workspaceId;
  }, [fetchPage, workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    fetchPage(1, { mode: 'load' });
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [fetchPage, workspaceId]);

  // Empty deps so query/filter changes do not trigger a duplicate refresh alongside the useEffect above.
  useFocusEffect(
    useCallback(() => {
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return;
      }
      if (workspaceIdRef.current) {
        fetchPageRef.current(1, { mode: 'refresh' });
      }
    }, [])
  );

  const handleRefresh = useCallback(() => {
    if (!workspaceId) {
      retry?.(fetchError?.workspaces ? 'workspaces' : undefined);
      return;
    }
    fetchPage(1, { mode: 'refresh' });
  }, [fetchError?.workspaces, fetchPage, retry, workspaceId]);

  const handleLoadMore = useCallback(() => {
    if (
      !workspaceId ||
      loading ||
      refreshing ||
      loadingMore ||
      appendingRef.current ||
      page >= totalPages ||
      loadMoreError
    ) {
      return;
    }
    fetchPage(page + 1, { mode: 'append' });
  }, [fetchPage, loadMoreError, loading, loadingMore, page, refreshing, totalPages, workspaceId]);

  const handleOpenIssue = useCallback(
    (issue) => {
      const targetId = issue?.id ?? issue?.identifier;
      if (!targetId) return;
      router.push({
        pathname: '/issues/[id]',
        params: { id: String(targetId), workspaceId: String(workspaceId || '') },
      });
    },
    [router, workspaceId]
  );

  const handleCreateIssue = useCallback(() => {
    router.push('/issues/new');
  }, [router]);

  const handleMoveIssue = useCallback(
    async (issue, nextStatusName) => {
      const issueId = idOf(issue);
      if (!workspaceId || !issueId || !nextStatusName) return;

      const previousStatus = issue?.status;
      setIssues((prev) =>
        prev.map((item) =>
          idOf(item) === issueId ? { ...item, status: nextStatusName } : item
        )
      );
      setError(null);

      try {
        const res = await apiClient.patch(
          `/issues/${encodeURIComponent(issueId)}`,
          { status: nextStatusName }
        );
        const updated = res?.issue ?? res;
        if (updated && typeof updated === 'object') {
          setIssues((prev) =>
            prev.map((item) =>
              idOf(item) === issueId ? { ...item, ...updated } : item
            )
          );
        }
      } catch (err) {
        setIssues((prev) =>
          prev.map((item) =>
            idOf(item) === issueId ? { ...item, status: previousStatus } : item
          )
        );
        setError(err?.message || 'Unable to update issue status. Check your connection and retry.');
      }
    },
    [apiClient, workspaceId]
  );

  const activeFiltersCount = [teamFilter, statusFilter, priorityFilter].filter(Boolean).length;
  const clearAllFilters = useCallback(() => {
    setTeamFilter(null);
    setStatusFilter(null);
    setPriorityFilter(null);
    setSearchInput('');
    setDebouncedQuery('');
  }, []);

  const statusChipLabel = useMemo(() => {
    if (!statusFilter) return 'Status';
    const match = statusOptions.find((opt) => String(opt.value) === String(statusFilter));
    return match ? match.label : String(statusFilter);
  }, [statusFilter, statusOptions]);

  const priorityChipLabel = useMemo(() => {
    if (!priorityFilter) return 'Priority';
    return PRIORITY_META[priorityFilter]?.label || String(priorityFilter);
  }, [priorityFilter]);

  const teamChipLabel = useMemo(() => {
    if (!teamFilter) return 'Team';
    return selectedTeam?.key || selectedTeam?.name || 'Team';
  }, [selectedTeam, teamFilter]);

  const renderEmpty = () => {
    if (loading && issues.length === 0) {
      return (
        <View style={styles.centeredState}>
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={styles.mutedText}>Loading issues</Text>
        </View>
      );
    }

    if (error && issues.length === 0) {
      return (
        <EmptyState
          title="Unable to load issues"
          message={error}
          actionLabel="Retry"
          onAction={() => fetchPage(1, { mode: 'load' })}
        />
      );
    }

    const hasFilters = Boolean(debouncedQuery || activeFiltersCount > 0 || scope === 'my');
    return (
      <EmptyState
        title={hasFilters ? 'No matching issues' : 'No issues yet'}
        message={
          hasFilters
            ? 'Adjust search or filters to see more issues in this workspace.'
            : 'Create the first issue to start tracking work in this workspace.'
        }
        actionLabel={debouncedQuery || activeFiltersCount > 0 ? 'Clear filters' : 'New issue'}
        onAction={debouncedQuery || activeFiltersCount > 0 ? clearAllFilters : handleCreateIssue}
      />
    );
  };

  if (loadingWorkspaces && !workspaceId) {
    return (
      <View style={styles.centeredState}>
        <ActivityIndicator color={colors.accent} size="small" />
        <Text style={styles.mutedText}>Loading workspaces</Text>
      </View>
    );
  }

  if (fetchError?.workspaces && workspaces.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.topBarTitle}>Workspaces</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            onPress={signOut}
            style={styles.iconButton}
          >
            <LogOut color={colors.textSecondary} size={16} />
          </TouchableOpacity>
        </View>
        <EmptyState
          title="Unable to load workspaces"
          message={fetchError.workspaces}
          actionLabel="Retry"
          onAction={() => retry('workspaces')}
        />
      </View>
    );
  }

  if (!loadingWorkspaces && workspaces.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.topBarTitle}>Workspaces</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            onPress={signOut}
            style={styles.iconButton}
          >
            <LogOut color={colors.textSecondary} size={16} />
          </TouchableOpacity>
        </View>
        <EmptyState
          title="No workspaces"
          message="Join or create a workspace in Orbital to view and manage issues."
          actionLabel="Retry"
          onAction={() => retry('workspaces')}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <RetroDots />
      <View style={styles.topBar}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Select workspace"
          onPress={() => setActivePicker('workspace')}
          style={styles.workspacePill}
        >
          <View style={styles.monogram}>
            <Text style={styles.monogramText}>{initialsFor(workspace?.name)}</Text>
          </View>
          <Text numberOfLines={1} style={styles.workspaceName}>
            {workspace?.name || 'Workspace'}
          </Text>
          <ChevronDown color={colors.textMuted} size={14} />
        </TouchableOpacity>

        <View style={styles.topBarRight}>
          <PixelSprite name="rocket" scale={2} />
          {totalCount > 0 ? <Text style={styles.countBadge}>{totalCount}</Text> : null}
        </View>
      </View>

      <View style={styles.controls}>
        <View style={styles.scopeAndViewRow}>
          <View style={styles.segmentRow}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: scope === 'my' }}
              onPress={() => setScope('my')}
              style={[styles.segmentButton, scope === 'my' && styles.segmentButtonActive]}
            >
              <Text style={[styles.segmentText, scope === 'my' && styles.segmentTextActive]}>
                My issues
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: scope === 'all' }}
              onPress={() => setScope('all')}
              style={[styles.segmentButton, scope === 'all' && styles.segmentButtonActive]}
            >
              <Text style={[styles.segmentText, scope === 'all' && styles.segmentTextActive]}>
                All issues
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.viewToggle}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="List view"
              accessibilityState={{ selected: viewMode === 'list' }}
              onPress={() => setViewMode('list')}
              style={[
                styles.viewToggleButton,
                viewMode === 'list' && styles.segmentButtonActive,
              ]}
            >
              <List
                color={viewMode === 'list' ? colors.textPrimary : colors.textSecondary}
                size={16}
              />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Board view"
              accessibilityState={{ selected: viewMode === 'board' }}
              onPress={() => setViewMode('board')}
              style={[
                styles.viewToggleButton,
                viewMode === 'board' && styles.segmentButtonActive,
              ]}
            >
              <Columns3
                color={viewMode === 'board' ? colors.textPrimary : colors.textSecondary}
                size={16}
              />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Search color={colors.textMuted} size={16} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search issues"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {searchInput.length > 0 ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearchInput('')}
              style={styles.clearSearchButton}
            >
              <X color={colors.textMuted} size={14} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setActivePicker('status')}
            style={[styles.chip, statusFilter && styles.chipActive]}
          >
            <Text style={[styles.chipText, statusFilter && styles.chipTextActive]}>
              {statusChipLabel}
            </Text>
            <ChevronDown
              color={statusFilter ? colors.textPrimary : colors.textMuted}
              size={14}
            />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setActivePicker('priority')}
            style={[styles.chip, priorityFilter && styles.chipActive]}
          >
            <Text style={[styles.chipText, priorityFilter && styles.chipTextActive]}>
              {priorityChipLabel}
            </Text>
            <ChevronDown
              color={priorityFilter ? colors.textPrimary : colors.textMuted}
              size={14}
            />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setActivePicker('team')}
            style={[styles.chip, teamFilter && styles.chipActive]}
          >
            <Text style={[styles.chipText, teamFilter && styles.chipTextActive]}>
              {teamChipLabel}
            </Text>
            <ChevronDown color={teamFilter ? colors.textPrimary : colors.textMuted} size={14} />
          </TouchableOpacity>

          {activeFiltersCount > 0 ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={clearAllFilters}
              style={styles.clearChip}
            >
              <X color={colors.textSecondary} size={14} />
              <Text style={styles.clearChipText}>Clear</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </View>

      {error && issues.length > 0 ? (
        <View style={styles.inlineBanner}>
          <Text style={styles.inlineBannerText}>{error}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={handleRefresh}>
            <Text style={styles.inlineBannerAction}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {viewMode === 'board' ? (
        loading && issues.length === 0 ? (
          renderEmpty()
        ) : error && issues.length === 0 ? (
          renderEmpty()
        ) : (
          <IssuesBoard
            issues={issues}
            teamMap={teamMap}
            selectedTeam={selectedTeam}
            onPressIssue={handleOpenIssue}
            onMoveIssue={handleMoveIssue}
            refreshing={refreshing}
            onRefresh={handleRefresh}
          />
        )
      ) : (
        <FlatList
          data={issues}
          keyExtractor={(item) => String(idOf(item) || item.identifier)}
          renderItem={({ item }) => (
            <IssueRow
              issue={item}
              team={teamMap.get(String(item.teamId ?? item.team?.id ?? '')) || item.team || null}
              onPress={() => handleOpenIssue(item)}
            />
          )}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator color={colors.accent} size="small" />
              </View>
            ) : loadMoreError ? (
              <View style={styles.footerError}>
                <Text style={styles.footerErrorText}>{loadMoreError}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => {
                    setLoadMoreError(null);
                    fetchPage(page + 1, { mode: 'append' });
                  }}
                  style={styles.footerRetryButton}
                >
                  <Text style={styles.footerRetryText}>Load more</Text>
                </TouchableOpacity>
              </View>
            ) : null
          }
          contentContainerStyle={[
            issues.length === 0 ? styles.emptyListContent : styles.listContent,
          ]}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        />
      )}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="New issue"
        onPress={handleCreateIssue}
        style={styles.fab}
      >
        <Plus color={colors.onAccent} size={20} />
      </TouchableOpacity>

      <PickerSheet
        visible={activePicker === 'workspace'}
        title="Workspace"
        options={workspaceOptions}
        value={workspaceId}
        onCommit={(nextId) => {
          setActivePicker(null);
          if (nextId && String(nextId) !== String(workspaceId)) {
            switchWorkspace?.(nextId);
          }
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'status'}
        title="Status"
        options={statusOptions}
        value={statusFilter}
        allowClear
        clearLabel="All statuses"
        onCommit={(nextStatus) => {
          setActivePicker(null);
          setStatusFilter(nextStatus || null);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'priority'}
        title="Priority"
        options={priorityOptions}
        value={priorityFilter}
        allowClear
        clearLabel="All priorities"
        onCommit={(nextPriority) => {
          setActivePicker(null);
          setPriorityFilter(nextPriority || null);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'team'}
        title="Team"
        options={teamOptions}
        value={teamFilter}
        allowClear
        clearLabel="All teams"
        onCommit={(nextTeam) => {
          setActivePicker(null);
          setTeamFilter(nextTeam || null);
          setStatusFilter(null);
        }}
        onClose={() => setActivePicker(null)}
      />
    </View>
  );
}

function createStyles(colors, isSky, isRetro, fonts) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centeredState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
      padding: spacing.xl,
      gap: spacing.md,
    },
    mutedText: {
      color: colors.textSecondary,
      fontSize: 14,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: isRetro
        ? colors.surface
        : isSky
          ? colors.background
          : colors.surface,
      borderBottomWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderBottomColor: isRetro ? colors.ink : colors.border,
      gap: spacing.sm,
    },
    topBarTitle: {
      color: colors.textPrimary,
      fontSize: isSky ? 18 : 15,
      fontWeight: isSky ? '700' : '600',
      letterSpacing: isSky ? -0.3 : 0,
    },
    topBarRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    workspacePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: minTouchTarget,
      maxWidth: '72%',
      paddingHorizontal: isSky ? spacing.md : spacing.sm,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.md,
      backgroundColor: isRetro
        ? colors.surfaceActive
        : isSky
          ? colors.tints?.sky || colors.surface
          : colors.surfaceHover,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
    },
    monogram: {
      width: 24,
      height: 24,
      borderRadius: isSky ? 9999 : radii.sm,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surface,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monogramText: {
      ...numericText,
      color: colors.textPrimary,
      fontSize: 11,
      fontWeight: '600',
    },
    workspaceName: {
      flexShrink: 1,
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : isSky ? '600' : '500',
      fontFamily: fonts.semibold,
    },
    countBadge: {
      ...numericText,
      color: colors.textSecondary,
      fontSize: 12,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: isSky ? 9999 : radii.sm,
      backgroundColor: isSky ? colors.surface : colors.surfaceHover,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
    },
    iconButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isSky ? 9999 : radii.md,
      backgroundColor: isSky ? colors.surface : colors.surfaceHover,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
    },
    controls: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
      borderBottomWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderBottomColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isRetro ? 'transparent' : colors.background,
    },
    scopeAndViewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    segmentRow: {
      flex: 1,
      flexDirection: 'row',
      padding: spacing.xs,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      backgroundColor: colors.surface,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      gap: spacing.xs,
    },
    segmentButton: {
      flex: 1,
      minHeight: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isRetro ? 2 : isSky ? 9999 : radii.sm,
    },
    viewToggle: {
      flexDirection: 'row',
      padding: spacing.xs,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      backgroundColor: colors.surface,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      gap: spacing.xs,
    },
    viewToggleButton: {
      width: minTouchTarget - 8,
      height: minTouchTarget - 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isRetro ? 2 : isSky ? 9999 : radii.sm,
    },
    segmentButtonActive: {
      backgroundColor: isRetro
        ? colors.accentFill
        : isSky
          ? colors.tints?.inner || colors.surfaceActive
          : colors.surfaceActive,
    },
    segmentText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : isSky ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
    },
    segmentTextActive: {
      color: colors.textPrimary,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      borderRadius: isRetro ? 4 : isSky ? 18 : radii.md,
    },
    searchInput: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      paddingVertical: spacing.sm,
    },
    clearSearchButton: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.md,
      backgroundColor: colors.surface,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 3 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 3 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
    },
    chipActive: {
      backgroundColor: isRetro
        ? colors.accentFill
        : isSky
          ? colors.tints?.lavender || colors.surfaceActive
          : colors.surfaceActive,
      borderColor: isRetro ? colors.ink : isSky ? 'transparent' : colors.textMuted,
    },
    chipText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: isSky ? '600' : '500',
    },
    chipTextActive: {
      color: colors.textPrimary,
    },
    clearChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: isSky ? 9999 : radii.md,
      backgroundColor: colors.surfaceHover,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
    },
    clearChipText: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    inlineBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.danger,
      gap: spacing.md,
    },
    inlineBannerText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13,
    },
    inlineBannerAction: {
      color: colors.textPrimary,
      fontSize: 13,
      fontWeight: '500',
    },
    separator: {
      height: 1,
      backgroundColor: colors.border,
    },
    listContent: {
      paddingHorizontal: isRetro || isSky ? spacing.lg : 0,
      paddingTop: isRetro || isSky ? spacing.sm : 0,
      gap: isRetro || isSky ? spacing.sm : 0,
      paddingBottom: 96,
    },
    emptyListContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: spacing.lg,
      paddingBottom: 96,
    },
    footerLoader: {
      paddingVertical: spacing.lg,
      alignItems: 'center',
    },
    footerError: {
      padding: spacing.lg,
      alignItems: 'center',
      gap: spacing.sm,
    },
    footerErrorText: {
      color: colors.danger,
      fontSize: 13,
      textAlign: 'center',
    },
    footerRetryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isSky ? 9999 : radii.md,
      backgroundColor: colors.surfaceHover,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
    },
    footerRetryText: {
      color: colors.textPrimary,
      fontSize: 13,
      fontWeight: '500',
    },
    fab: {
      position: 'absolute',
      right: spacing.lg,
      bottom: spacing.lg,
      width: 56,
      height: 56,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.xl,
      backgroundColor: isRetro || isSky ? colors.accentFill : colors.accent,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 5 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 5 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.accentHover,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
