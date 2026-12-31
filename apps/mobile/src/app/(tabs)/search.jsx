import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Folder, Search as SearchIcon, X } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { IssueRow } from '../../components/IssueRow.jsx';
import { idOf } from '../../lib/issues.js';
import { issueRoute } from '../../lib/notifications.js';
import { minTouchTarget, numericText, radii, spacing, useTheme } from '../../lib/theme.js';

const DEBOUNCE_MS = 300;
const SEARCH_LIMIT = 20;
const MAX_QUERY_LENGTH = 100;

function extractSearchResults(payload) {
  if (!payload || typeof payload !== 'object') {
    return { issues: [], projects: [] };
  }
  const issues = Array.isArray(payload.issues) ? payload.issues : [];
  const projects = Array.isArray(payload.projects) ? payload.projects : [];
  return { issues, projects };
}

function projectKeycap(project) {
  const source = project?.key || project?.identifier || project?.name || 'PR';
  return String(source).trim().slice(0, 2).toUpperCase();
}

export default function SearchScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const { workspaceId, workspacesLoaded, loadingWorkspaces, fetchError, retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();

  const [input, setInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [issues, setIssues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [resultsWorkspaceId, setResultsWorkspaceId] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [error, setError] = useState(null);

  const generationRef = useRef(0);
  const abortRef = useRef(null);

  useEffect(() => {
    generationRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    const trimmed = input.trim().slice(0, MAX_QUERY_LENGTH);
    if (!trimmed) {
      setDebouncedQuery('');
      setIssues([]);
      setProjects([]);
      setResultsWorkspaceId(null);
      setStatus('idle');
      setError(null);
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    generationRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
    }
    setIssues([]);
    setProjects([]);
    setResultsWorkspaceId(null);
    setError(null);
    setStatus('idle');
  }, [workspaceId]);

  const runSearch = useCallback(
    async (query, activeWsId) => {
      const trimmed = String(query || '').trim().slice(0, MAX_QUERY_LENGTH);
      if (!activeWsId || !trimmed) {
        setStatus('idle');
        setIssues([]);
        setProjects([]);
        setResultsWorkspaceId(null);
        setError(null);
        return;
      }

      const gen = (generationRef.current += 1);
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setStatus('loading');
      setError(null);

      try {
        const data = await apiClient.get(
          `/workspaces/${encodeURIComponent(activeWsId)}/search?q=${encodeURIComponent(trimmed)}&type=all&limit=${SEARCH_LIMIT}`,
          { signal: controller.signal }
        );
        if (gen !== generationRef.current) return;

        const parsed = extractSearchResults(data);
        setIssues(parsed.issues);
        setProjects(parsed.projects);
        setResultsWorkspaceId(activeWsId);
        setStatus('success');
      } catch (err) {
        if (err?.code === 'ABORTED' || gen !== generationRef.current) return;
        setError(err?.message || 'Unable to search right now. Check your connection and retry.');
        setStatus('error');
      }
    },
    [apiClient]
  );

  useEffect(() => {
    if (!workspaceId || !debouncedQuery) return;
    runSearch(debouncedQuery, workspaceId);
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [debouncedQuery, runSearch, workspaceId]);

  const handleOpenIssue = useCallback(
    (issue) => {
      const capturedWsId = resultsWorkspaceId;
      if (!capturedWsId) return;
      const route = issueRoute({
        issueId: idOf(issue),
        issueIdentifier: issue?.identifier,
        workspaceId: capturedWsId,
      });
      if (route) {
        router.push(route);
      }
    },
    [resultsWorkspaceId, router]
  );

  const handleOpenProject = useCallback(
    (project) => {
      const projectId = idOf(project);
      if (!projectId) return;
      router.push({
        pathname: '/projects/[id]',
        params: { id: String(projectId) },
      });
    },
    [router]
  );

  const sections = useMemo(() => {
    const next = [];
    if (issues.length > 0) {
      next.push({
        key: 'issues',
        title: 'Issues',
        count: issues.length,
        data: issues,
      });
    }
    if (projects.length > 0) {
      next.push({
        key: 'projects',
        title: 'Projects',
        count: projects.length,
        data: projects,
      });
    }
    return next;
  }, [issues, projects]);

  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const renderSectionHeader = ({ section }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{section.title}</Text>
      <Text style={[styles.sectionCount, numericText]}>{section.count}</Text>
    </View>
  );

  const renderItem = ({ item, section }) => {
    if (section.key === 'issues') {
      return (
        <IssueRow
          issue={item}
          team={item.team || null}
          onPress={() => handleOpenIssue(item)}
        />
      );
    }

    const name = item?.name || 'Untitled project';
    const projectStatus = item?.status || null;
    const keycap = projectKeycap(item);
    const projectId = idOf(item);

    return (
      <Pressable
        onPress={() => handleOpenProject(item)}
        disabled={!projectId}
        accessibilityRole="button"
        accessibilityLabel={`Open project ${name}`}
        style={({ pressed }) => [
          styles.projectRow,
          pressed && Boolean(projectId) && styles.projectRowPressed,
        ]}
      >
        <View style={styles.projectKeycap}>
          <Text style={[styles.projectKeycapText, numericText]}>{keycap}</Text>
        </View>
        <View style={styles.projectInfo}>
          <Text style={styles.projectName} numberOfLines={1}>
            {name}
          </Text>
          {item?.description ? (
            <Text style={styles.projectDescription} numberOfLines={1}>
              {item.description}
            </Text>
          ) : null}
        </View>
        {projectStatus ? (
          <View style={styles.projectStatusBadge}>
            <Text style={styles.projectStatusText}>{String(projectStatus)}</Text>
          </View>
        ) : (
          <Folder size={16} color={colors.textMuted} strokeWidth={1.75} />
        )}
      </Pressable>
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

  if (fetchError?.workspaces && !workspaceId) {
    return (
      <View style={[styles.container, styles.paddedState]}>
        <EmptyState
          icon={SearchIcon}
          title="Unable to load workspaces"
          message={fetchError.workspaces}
          actionLabel="Retry"
          onAction={() => retry('workspaces')}
        />
      </View>
    );
  }

  if (workspacesLoaded && !workspaceId) {
    return (
      <View style={[styles.container, styles.paddedState]}>
        <EmptyState
          icon={SearchIcon}
          title="No workspace selected"
          message="Accept an invitation or join a workspace in Settings to search."
          actionLabel="Open settings"
          onAction={() => router.push('/settings')}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <RetroDots />
      <View style={styles.searchBar}>
        <View style={styles.searchBox}>
          <SearchIcon size={16} color={colors.textMuted} strokeWidth={1.75} />
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Search issues and projects"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={MAX_QUERY_LENGTH}
            accessibilityLabel="Search issues and projects"
            style={styles.searchInput}
          />
          {input.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setInput('')}
              style={styles.clearButton}
            >
              <X size={16} color={colors.textMuted} strokeWidth={1.75} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {status === 'idle' ? (
        <View style={styles.paddedState}>
          <EmptyState
            icon={SearchIcon}
            title="Search issues and projects"
            message="Find issues by identifier, title, or description, and projects by name."
          />
        </View>
      ) : null}

      {status === 'loading' ? (
        <View style={styles.centeredState}>
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={styles.mutedText}>Searching</Text>
        </View>
      ) : null}

      {status === 'error' ? (
        <View style={styles.paddedState}>
          <EmptyState
            icon={SearchIcon}
            title="Search failed"
            message={error}
            actionLabel="Retry"
            onAction={() => runSearch(debouncedQuery, workspaceId)}
          />
        </View>
      ) : null}

      {status === 'success' && sections.length === 0 ? (
        <View style={styles.paddedState}>
          <EmptyState
            icon={SearchIcon}
            title="No results"
            message={`No issues or projects matched "${debouncedQuery}".`}
          />
        </View>
      ) : null}

      {status === 'success' && sections.length > 0 ? (
        <SectionList
          sections={sections}
          keyExtractor={(item, idx) => String(idOf(item) || item?.identifier || idx)}
          renderSectionHeader={renderSectionHeader}
          renderItem={renderItem}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        />
      ) : null}
    </View>
  );
}

function createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const isCardList = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const borderAccent = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centeredState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.md,
    },
    paddedState: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.lg,
    },
    mutedText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    searchBar: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      backgroundColor: isRetro ? 'transparent' : isSky ? colors.background : colors.surface,
      borderBottomWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomColor: borderAccent,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: minTouchTarget,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 9999 : isSky ? 9999 : radii.lg,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderColor: borderAccent,
      backgroundColor: isCardList ? colors.surface : colors.background,
      gap: spacing.sm,
    },
    searchInput: {
      flex: 1,
      minHeight: minTouchTarget,
      fontSize: 15,
      color: colors.textPrimary,
      paddingVertical: spacing.sm,
    },
    clearButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listContent: {
      paddingHorizontal: isCardList ? spacing.lg : 0,
      gap: isCardList ? spacing.sm : 0,
      paddingBottom: spacing.xl,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: isCardList ? spacing.xs : spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: isCardList ? 'transparent' : colors.surface,
      borderBottomWidth: isCardList ? 0 : 1,
      borderBottomColor: colors.border,
    },
    sectionTitle: {
      fontSize: isSky ? 14 : 13,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: isSky ? colors.textPrimary : colors.textSecondary,
    },
    sectionCount: {
      fontSize: 12,
      color: colors.textMuted,
    },
    projectRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
      backgroundColor: isSky
        ? colors.tints?.mint || colors.surface
        : isCardList
          ? colors.surface
          : colors.background,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 12 : isSky ? 20 : 0,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 3 : isLagoon ? 1 : isSky ? 0 : 1,
      borderColor: borderAccent,
    },
    projectRowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    projectKeycap: {
      width: 28,
      height: 28,
      borderRadius: isComic ? 4 : isSketch ? 8 : isLagoon ? 8 : isInk ? 6 : isSky ? 9999 : radii.md,
      borderWidth: isSky ? 0 : isComic || isSketch || isInk ? 1.5 : 1,
      borderColor: isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.surface : colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    projectKeycapText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    projectInfo: {
      flex: 1,
      gap: 2,
    },
    projectName: {
      fontSize: 15,
      fontWeight: fonts.semibold ? '400' : isSky ? '600' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    projectDescription: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    projectStatusBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: isSky ? 9999 : radii.sm,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.surface : colors.surface,
    },
    projectStatusText: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.textSecondary,
    },
  });
}
