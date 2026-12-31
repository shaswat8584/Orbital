import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Lock,
  MessageSquare,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { CriteriaList } from '../../components/CriteriaList.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { PickerSheet } from '../../components/PickerSheet.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { PriorityBadge } from '../../components/PriorityBadge.jsx';
import { StatusPill } from '../../components/StatusPill.jsx';
import {
  assignableMembers,
  githubLinkView,
  githubPublishOptions,
  idOf,
  isWorkspaceAdmin,
  labelsForTeam,
  PRIORITY_META,
  PRIORITY_OPTIONS,
  resolveStatus,
  statusesForTeam,
} from '../../lib/issues.js';
import { minTouchTarget, numericText, radii, spacing, useTheme } from '../../lib/theme.js';

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatActivityMessage(activity) {
  if (activity?.message) return activity.message;
  if (activity?.description) return activity.description;
  const actor = activity?.actor?.name || activity?.user?.name || 'Someone';
  const action = activity?.action || activity?.type || 'updated issue';
  return `${actor} ${String(action).replace(/_/g, ' ')}`;
}

function extractLabelIds(issue) {
  if (Array.isArray(issue?.labelIds)) {
    return issue.labelIds.map((item) => idOf(item)).filter(Boolean);
  }
  if (Array.isArray(issue?.labels)) {
    return issue.labels.map((label) => idOf(label)).filter(Boolean);
  }
  return [];
}

function findGithubLink(links) {
  if (!Array.isArray(links)) return null;
  return (
    links.find((item) => {
      const provider = String(item?.provider || item?.type || '').toLowerCase();
      return provider === 'github';
    }) || null
  );
}

export default function IssueDetailScreen() {
  const router = useRouter();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );
  const { id, workspaceId: paramWorkspaceId, syncWarning } = useLocalSearchParams();
  const { user, apiClient } = useAuth();
  const {
    workspaces,
    workspaceId,
    workspace,
    teams,
    members,
    labels,
    projects,
    loadingWorkspaces,
    workspacesLoaded,
    fetchError,
    retry,
    switchWorkspace,
  } = useWorkspace();

  const rawParamId = Array.isArray(id) ? id[0] : id;
  const rawParamWorkspaceId = Array.isArray(paramWorkspaceId)
    ? paramWorkspaceId[0]
    : paramWorkspaceId;
  const showInitialSyncWarning =
    (Array.isArray(syncWarning) ? syncWarning[0] : syncWarning) === '1';

  // Wait for workspace list before binding so deep links never fall back to the wrong workspace.
  const [originWorkspaceId, setOriginWorkspaceId] = useState(null);
  const [workspaceInaccessible, setWorkspaceInaccessible] = useState(false);
  const switchedToParamRef = useRef(false);

  useEffect(() => {
    if (loadingWorkspaces || !workspacesLoaded) return;

    const currentWs = workspaceId ? String(workspaceId) : null;

    if (originWorkspaceId) {
      if (currentWs && currentWs !== originWorkspaceId) {
        router.replace('/(tabs)');
      }
      return;
    }

    if (rawParamWorkspaceId) {
      const targetId = String(rawParamWorkspaceId);
      const exists = workspaces.some((ws) => String(idOf(ws)) === targetId);
      if (!exists) {
        setWorkspaceInaccessible(true);
        setLoading(false);
        return;
      }
      setWorkspaceInaccessible(false);
      if (currentWs !== targetId) {
        if (!switchedToParamRef.current) {
          switchedToParamRef.current = true;
          switchWorkspace?.(targetId);
        }
        return;
      }
      setOriginWorkspaceId(targetId);
      return;
    }

    if (currentWs) {
      setWorkspaceInaccessible(false);
      setOriginWorkspaceId(currentWs);
    } else if (workspaces.length === 0) {
      setWorkspaceInaccessible(true);
      setLoading(false);
    }
  }, [
    loadingWorkspaces,
    workspacesLoaded,
    originWorkspaceId,
    rawParamWorkspaceId,
    router,
    switchWorkspace,
    workspaceId,
    workspaces,
  ]);

  const originWorkspace = useMemo(
    () => workspaces.find((ws) => String(idOf(ws)) === String(originWorkspaceId)) || workspace,
    [originWorkspaceId, workspace, workspaces]
  );

  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [patching, setPatching] = useState(false);
  const [patchError, setPatchError] = useState(null);
  const [deletingIssue, setDeletingIssue] = useState(false);
  const patchInFlightRef = useRef(false);
  const issueLoadGenRef = useRef(0);
  const commentsLoadGenRef = useRef(0);
  const activitiesLoadGenRef = useRef(0);
  const linksLoadGenRef = useRef(0);
  const integrationLoadGenRef = useRef(0);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const editingTitleRef = useRef(false);
  const editingDescriptionRef = useRef(false);

  useEffect(() => {
    editingTitleRef.current = editingTitle;
  }, [editingTitle]);

  useEffect(() => {
    editingDescriptionRef.current = editingDescription;
  }, [editingDescription]);

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentActionError, setCommentActionError] = useState(null);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentDraft, setEditingCommentDraft] = useState('');
  const [mutatingCommentId, setMutatingCommentId] = useState(null);

  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState(null);
  const [activitiesExpanded, setActivitiesExpanded] = useState(true);

  const [links, setLinks] = useState([]);
  const [linksLoading, setLinksLoading] = useState(false);
  const [linksError, setLinksError] = useState(null);
  const [integration, setIntegration] = useState(null);
  const [selectedGithubRepo, setSelectedGithubRepo] = useState(null);
  const [githubActionLoading, setGithubActionLoading] = useState(false);
  const [githubActionError, setGithubActionError] = useState(null);

  const [activePicker, setActivePicker] = useState(null);
  // 'status' | 'priority' | 'assignee' | 'project' | 'labels' | 'githubRepo' | null

  const activeIssueId = issue?.id ? String(issue.id) : null;

  const loadComments = useCallback(
    async (canonicalId) => {
      if (!canonicalId) return;
      const gen = (commentsLoadGenRef.current += 1);
      setCommentsLoading(true);
      setCommentsError(null);
      try {
        const res = await apiClient.get(`/issues/${encodeURIComponent(canonicalId)}/comments`);
        if (gen !== commentsLoadGenRef.current) return;
        const list = Array.isArray(res) ? res : Array.isArray(res?.comments) ? res.comments : [];
        setComments(list);
      } catch (err) {
        if (gen !== commentsLoadGenRef.current) return;
        setCommentsError(err?.message || 'Unable to load comments.');
      } finally {
        if (gen === commentsLoadGenRef.current) {
          setCommentsLoading(false);
        }
      }
    },
    [apiClient]
  );

  const loadActivities = useCallback(
    async (canonicalId) => {
      if (!canonicalId) return;
      const gen = (activitiesLoadGenRef.current += 1);
      setActivitiesLoading(true);
      setActivitiesError(null);
      try {
        const res = await apiClient.get(`/issues/${encodeURIComponent(canonicalId)}/activities`);
        if (gen !== activitiesLoadGenRef.current) return;
        const list = Array.isArray(res)
          ? res
          : Array.isArray(res?.activities)
            ? res.activities
            : [];
        setActivities(list);
      } catch (err) {
        if (gen !== activitiesLoadGenRef.current) return;
        setActivitiesError(err?.message || 'Unable to load activity.');
      } finally {
        if (gen === activitiesLoadGenRef.current) {
          setActivitiesLoading(false);
        }
      }
    },
    [apiClient]
  );

  const loadLinks = useCallback(
    async (canonicalId) => {
      if (!canonicalId) return;
      const gen = (linksLoadGenRef.current += 1);
      setLinksLoading(true);
      setLinksError(null);
      try {
        const res = await apiClient.get(`/issues/${encodeURIComponent(canonicalId)}/links`);
        if (gen !== linksLoadGenRef.current) return;
        const list = Array.isArray(res?.links) ? res.links : Array.isArray(res) ? res : [];
        setLinks(list);
      } catch (err) {
        if (gen !== linksLoadGenRef.current) return;
        setLinksError(err?.message || 'Unable to load linked items.');
      } finally {
        if (gen === linksLoadGenRef.current) {
          setLinksLoading(false);
        }
      }
    },
    [apiClient]
  );

  const loadIntegration = useCallback(async () => {
    if (!originWorkspaceId) return;
    const gen = (integrationLoadGenRef.current += 1);
    try {
      const res = await apiClient.get(
        `/workspaces/${encodeURIComponent(originWorkspaceId)}/integrations/github`
      );
      if (gen !== integrationLoadGenRef.current) return;
      setIntegration(res?.integration ?? null);
    } catch {
      if (gen !== integrationLoadGenRef.current) return;
      setIntegration(null);
    }
  }, [apiClient, originWorkspaceId]);

  const loadIssue = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!rawParamId) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!originWorkspaceId || String(workspaceId || '') !== originWorkspaceId) {
        return;
      }
      if (patchInFlightRef.current) {
        if (isRefresh) setRefreshing(false);
        return;
      }

      const gen = (issueLoadGenRef.current += 1);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      setNotFound(false);

      try {
        const qs = `workspaceId=${encodeURIComponent(originWorkspaceId)}`;
        const res = await apiClient.get(`/issues/${encodeURIComponent(rawParamId)}?${qs}`);
        if (gen !== issueLoadGenRef.current) return;
        const fetched = res?.issue ?? res;
        if (!fetched?.id) {
          setNotFound(true);
          setIssue(null);
          return;
        }
        setIssue(fetched);
        if (!isRefresh || !editingTitleRef.current) {
          setTitleDraft(fetched.title || '');
        }
        if (!isRefresh || !editingDescriptionRef.current) {
          setDescriptionDraft(fetched.description || '');
        }

        const canonicalId = String(fetched.id);
        loadComments(canonicalId);
        loadActivities(canonicalId);
        loadLinks(canonicalId);
        loadIntegration();
      } catch (err) {
        if (gen !== issueLoadGenRef.current) return;
        if (err?.status === 404) {
          setNotFound(true);
          setIssue(null);
        } else {
          setLoadError(err?.message || 'Unable to load issue.');
        }
      } finally {
        if (gen === issueLoadGenRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      apiClient,
      loadActivities,
      loadComments,
      loadIntegration,
      loadLinks,
      originWorkspaceId,
      rawParamId,
      workspaceId,
    ]
  );

  useEffect(() => {
    return () => {
      issueLoadGenRef.current += 1;
      commentsLoadGenRef.current += 1;
      activitiesLoadGenRef.current += 1;
      linksLoadGenRef.current += 1;
      integrationLoadGenRef.current += 1;
    };
  }, [rawParamId, originWorkspaceId]);

  useEffect(() => {
    loadIssue();
  }, [loadIssue]);

  const team = useMemo(() => {
    const teamId = idOf(issue?.teamId) ?? idOf(issue?.team);
    if (teamId) {
      const found = teams.find((t) => String(idOf(t)) === String(teamId));
      if (found) return found;
    }
    return issue?.team || null;
  }, [issue?.team, issue?.teamId, teams]);

  const statusOptions = useMemo(
    () =>
      statusesForTeam(team).map((item) => ({
        value: item.name,
        label: item.name,
        color: item.color,
      })),
    [team]
  );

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

  const currentAssigneeId = idOf(issue?.assigneeId) ?? idOf(issue?.assignee) ?? null;

  const memberOptions = useMemo(
    () =>
      assignableMembers(members, idOf(team), currentAssigneeId).map((member) => {
        const memberUser = member.user ?? member;
        return {
          value: idOf(memberUser) || idOf(member),
          label: memberUser.name || memberUser.email || 'Member',
          subtitle: memberUser.email || undefined,
        };
      }),
    [currentAssigneeId, members, team]
  );

  const projectOptions = useMemo(
    () =>
      projects.map((project) => ({
        value: idOf(project),
        label: project.name || 'Project',
      })),
    [projects]
  );

  const teamLabels = useMemo(() => labelsForTeam(labels, idOf(team)), [labels, team]);
  const labelOptions = useMemo(
    () =>
      teamLabels.map((label) => ({
        value: idOf(label),
        label: label.name || 'Label',
      })),
    [teamLabels]
  );

  const publishMeta = useMemo(
    () => githubPublishOptions(integration, originWorkspace?.role, 'detail'),
    [integration, originWorkspace?.role]
  );

  useEffect(() => {
    if (!selectedGithubRepo && publishMeta?.repos?.length > 0) {
      const first = publishMeta.repos[0];
      setSelectedGithubRepo(typeof first === 'string' ? first : first?.fullName || first?.value);
    }
  }, [publishMeta, selectedGithubRepo]);

  const githubLink = useMemo(() => findGithubLink(links), [links]);
  const ghView = useMemo(() => (githubLink ? githubLinkView(githubLink) : null), [githubLink]);

  const patchIssue = useCallback(
    async (payload, { optimistic } = {}) => {
      if (patchInFlightRef.current || !activeIssueId) return false;
      patchInFlightRef.current = true;
      issueLoadGenRef.current += 1;
      setRefreshing(false);
      setPatching(true);
      setPatchError(null);

      const body = { ...payload };
      delete body.teamId;
      const rollbackKeys = new Set([
        ...Object.keys(body),
        ...(optimistic ? Object.keys(optimistic) : []),
      ]);
      const rollbackValues = {};
      if (issue) {
        for (const key of rollbackKeys) {
          rollbackValues[key] = issue[key];
        }
      }
      if (optimistic) {
        setIssue((cur) => (cur ? { ...cur, ...optimistic } : cur));
      }

      try {
        const res = await apiClient.patch(`/issues/${encodeURIComponent(activeIssueId)}`, body);
        const updated = res?.issue ?? res;
        if (updated?.id) {
          setIssue(updated);
        } else {
          setIssue((cur) => (cur ? { ...cur, ...body } : cur));
        }
        loadActivities(activeIssueId);
        return true;
      } catch (err) {
        setIssue((cur) => (cur ? { ...cur, ...rollbackValues } : cur));
        setPatchError(err?.message || 'Unable to save changes.');
        return false;
      } finally {
        patchInFlightRef.current = false;
        setPatching(false);
      }
    },
    [activeIssueId, apiClient, issue, loadActivities]
  );

  const handleSaveTitle = useCallback(async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setPatchError('Title cannot be empty.');
      return;
    }
    if (trimmed.length > 250) {
      setPatchError('Title must be 250 characters or fewer.');
      return;
    }
    const ok = await patchIssue({ title: trimmed }, { optimistic: { title: trimmed } });
    if (ok) {
      setTitleDraft(trimmed);
      setEditingTitle(false);
    }
  }, [patchIssue, titleDraft]);

  const handleSaveDescription = useCallback(async () => {
    const ok = await patchIssue(
      { description: descriptionDraft },
      { optimistic: { description: descriptionDraft } }
    );
    if (ok) {
      setEditingDescription(false);
    }
  }, [descriptionDraft, patchIssue]);

  const handleDeleteIssue = useCallback(() => {
    if (!activeIssueId || deletingIssue) return;
    Alert.alert('Delete issue', 'This permanently removes the issue from the workspace.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeletingIssue(true);
          setPatchError(null);
          try {
            await apiClient.delete(`/issues/${encodeURIComponent(activeIssueId)}`);
            router.replace('/(tabs)');
          } catch (err) {
            setPatchError(err?.message || 'Unable to delete issue.');
            setDeletingIssue(false);
          }
        },
      },
    ]);
  }, [activeIssueId, apiClient, deletingIssue, router]);

  const handlePushToGithub = useCallback(async () => {
    if (!activeIssueId || !selectedGithubRepo || githubActionLoading) return;
    setGithubActionLoading(true);
    setGithubActionError(null);
    try {
      const res = await apiClient.post(
        `/issues/${encodeURIComponent(activeIssueId)}/links/github`,
        { repoFullName: selectedGithubRepo }
      );
      const link = res?.link ?? res;
      if (link) {
        const view = githubLinkView(link);
        if (view.errorMessage) {
          setGithubActionError(view.errorMessage);
        }
      }
      await loadLinks(activeIssueId);
      loadActivities(activeIssueId);
    } catch (err) {
      setGithubActionError(err?.message || 'Unable to push issue to GitHub.');
    } finally {
      setGithubActionLoading(false);
    }
  }, [activeIssueId, apiClient, githubActionLoading, loadActivities, loadLinks, selectedGithubRepo]);

  const handleRetryGithubSync = useCallback(async () => {
    if (!activeIssueId || githubActionLoading) return;
    setGithubActionLoading(true);
    setGithubActionError(null);
    try {
      const res = await apiClient.post(
        `/issues/${encodeURIComponent(activeIssueId)}/links/github/retry`,
        {}
      );
      const link = res?.link ?? res;
      if (link) {
        const view = githubLinkView(link);
        if (view.errorMessage) {
          setGithubActionError(view.errorMessage);
        }
      }
      await loadLinks(activeIssueId);
      loadActivities(activeIssueId);
    } catch (err) {
      setGithubActionError(err?.message || 'Unable to retry GitHub sync.');
    } finally {
      setGithubActionLoading(false);
    }
  }, [activeIssueId, apiClient, githubActionLoading, loadActivities, loadLinks]);

  const handleOpenGithubUrl = useCallback(async () => {
    if (!ghView?.canOpen || !ghView?.url) return;
    try {
      await Linking.openURL(ghView.url);
    } catch {
      setGithubActionError('Unable to open the GitHub URL on this device.');
    }
  }, [ghView]);

  const handleSubmitComment = useCallback(async () => {
    const body = commentDraft.trim();
    if (!body || !activeIssueId || submittingComment) return;
    setSubmittingComment(true);
    setCommentActionError(null);
    try {
      await apiClient.post(`/issues/${encodeURIComponent(activeIssueId)}/comments`, { body });
      setCommentDraft('');
      await Promise.all([loadComments(activeIssueId), loadActivities(activeIssueId)]);
    } catch (err) {
      setCommentActionError(err?.message || 'Unable to post comment.');
    } finally {
      setSubmittingComment(false);
    }
  }, [activeIssueId, apiClient, commentDraft, loadActivities, loadComments, submittingComment]);

  const handleSaveCommentEdit = useCallback(
    async (commentId) => {
      const body = editingCommentDraft.trim();
      if (!body || !commentId || mutatingCommentId) return;
      setMutatingCommentId(commentId);
      setCommentActionError(null);
      try {
        await apiClient.patch(`/comments/${encodeURIComponent(commentId)}`, { body });
        setEditingCommentId(null);
        setEditingCommentDraft('');
        await Promise.all([loadComments(activeIssueId), loadActivities(activeIssueId)]);
      } catch (err) {
        setCommentActionError(err?.message || 'Unable to update comment.');
      } finally {
        setMutatingCommentId(null);
      }
    },
    [activeIssueId, apiClient, editingCommentDraft, loadActivities, loadComments, mutatingCommentId]
  );

  const handleDeleteComment = useCallback(
    (commentId) => {
      if (!commentId || mutatingCommentId) return;
      Alert.alert('Delete comment', 'Remove this comment from the discussion?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setMutatingCommentId(commentId);
            setCommentActionError(null);
            try {
              await apiClient.delete(`/comments/${encodeURIComponent(commentId)}`);
              await Promise.all([loadComments(activeIssueId), loadActivities(activeIssueId)]);
            } catch (err) {
              setCommentActionError(err?.message || 'Unable to delete comment.');
            } finally {
              setMutatingCommentId(null);
            }
          },
        },
      ]);
    },
    [activeIssueId, apiClient, loadActivities, loadComments, mutatingCommentId]
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  const currentStatus = resolveStatus(issue, team);
  const currentAssigneeName = useMemo(() => {
    if (!currentAssigneeId) return 'Unassigned';
    if (issue?.assignee?.name) return issue.assignee.name;
    const match = memberOptions.find((m) => String(m.value) === String(currentAssigneeId));
    return match?.label || 'Assigned';
  }, [currentAssigneeId, issue?.assignee?.name, memberOptions]);

  const currentProjectId = idOf(issue?.projectId) ?? idOf(issue?.project) ?? null;
  const currentProjectName = useMemo(() => {
    if (!currentProjectId) return 'None';
    if (issue?.project?.name) return issue.project.name;
    const match = projectOptions.find((p) => String(p.value) === String(currentProjectId));
    return match?.label || 'Project';
  }, [currentProjectId, issue?.project?.name, projectOptions]);

  const currentLabelIds = useMemo(() => extractLabelIds(issue), [issue]);
  const currentLabelNames = useMemo(() => {
    if (currentLabelIds.length === 0) return 'None';
    const lookup = new Map();
    for (const lbl of labels) lookup.set(String(idOf(lbl)), lbl.name);
    if (Array.isArray(issue?.labels)) {
      for (const lbl of issue.labels) {
        if (lbl?.name) lookup.set(String(idOf(lbl)), lbl.name);
      }
    }
    return currentLabelIds
      .map((lid) => lookup.get(String(lid)))
      .filter(Boolean)
      .join(', ') || `${currentLabelIds.length} selected`;
  }, [currentLabelIds, issue?.labels, labels]);

  const repoPickerOptions = useMemo(
    () =>
      (publishMeta?.repos || []).map((repo) => {
        if (typeof repo === 'string') return { value: repo, label: repo };
        const value = repo.fullName || repo.value || repo.name;
        return { value, label: repo.label || value };
      }),
    [publishMeta]
  );

  const canAdminWorkspace = isWorkspaceAdmin(originWorkspace);

  if (!workspacesLoaded && !originWorkspaceId && fetchError?.workspaces) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft color={colors.textPrimary} size={16} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Issue</Text>
          <View style={styles.headerSpacer} />
        </View>
        <EmptyState
          title="Unable to load workspaces"
          message={fetchError.workspaces}
          actionLabel="Retry"
          onAction={() => retry('workspaces')}
        />
      </SafeAreaView>
    );
  }

  if (workspaceInaccessible) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft color={colors.textPrimary} size={16} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Issue</Text>
          <View style={styles.headerSpacer} />
        </View>
        <EmptyState
          title="Workspace not found or inaccessible"
          message="This workspace is unavailable or your account does not have access to it."
          actionLabel="Back to issues"
          onAction={handleBack}
        />
      </SafeAreaView>
    );
  }

  if (loading && !issue) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft color={colors.textPrimary} size={16} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Issue</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.centeredState}>
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={styles.mutedText}>Loading issue</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (notFound) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft color={colors.textPrimary} size={16} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Issue</Text>
          <View style={styles.headerSpacer} />
        </View>
        <EmptyState
          title="Issue not found"
          message="This issue may have been deleted or belongs to another workspace."
          actionLabel="Back to issues"
          onAction={handleBack}
        />
      </SafeAreaView>
    );
  }

  if (loadError && !issue) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft color={colors.textPrimary} size={16} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Issue</Text>
          <View style={styles.headerSpacer} />
        </View>
        <EmptyState
          title="Unable to load issue"
          message={loadError}
          actionLabel="Retry"
          onAction={() => loadIssue()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <RetroDots maskTop />
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleBack}
          style={styles.backButton}
        >
          <ArrowLeft color={colors.textPrimary} size={16} />
        </TouchableOpacity>

        <View style={styles.identifierBadge}>
          <Text style={styles.identifierText}>
            {issue?.identifier || issue?.key || rawParamId}
          </Text>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Delete issue"
          disabled={deletingIssue}
          onPress={handleDeleteIssue}
          style={styles.iconActionButton}
        >
          <Trash2 color={colors.textMuted} size={16} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadIssue({ isRefresh: true })}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {showInitialSyncWarning ? (
          <View style={styles.warningBanner}>
            <AlertCircle color={colors.warning} size={16} />
            <Text style={styles.warningBannerText}>
              Issue was created in Orbital, but GitHub sync failed. Review the GitHub card below to
              retry.
            </Text>
          </View>
        ) : null}

        {patchError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{patchError}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => setPatchError(null)}>
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.section}>
          {editingTitle ? (
            <View style={styles.editBlock}>
              <TextInput
                value={titleDraft}
                onChangeText={setTitleDraft}
                placeholder="Issue title"
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={250}
                style={styles.titleInput}
              />
              <View style={styles.editActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={patching}
                  onPress={handleSaveTitle}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{patching ? 'Saving' : 'Save'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={patching}
                  onPress={() => {
                    setTitleDraft(issue?.title || '');
                    setEditingTitle(false);
                  }}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setTitleDraft(issue?.title || '');
                setEditingTitle(true);
              }}
              style={styles.titleRow}
            >
              <Text style={styles.title}>{issue?.title}</Text>
              <Pencil color={colors.textMuted} size={14} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Description</Text>
            {!editingDescription ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setDescriptionDraft(issue?.description || '');
                  setEditingDescription(true);
                }}
                style={styles.inlineLinkButton}
              >
                <Pencil color={colors.textSecondary} size={14} />
                <Text style={styles.inlineLinkText}>Edit</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {editingDescription ? (
            <View style={styles.editBlock}>
              <TextInput
                value={descriptionDraft}
                onChangeText={setDescriptionDraft}
                placeholder="Add description or acceptance criteria"
                placeholderTextColor={colors.textMuted}
                multiline
                textAlignVertical="top"
                style={styles.descriptionInput}
              />
              <View style={styles.editActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={patching}
                  onPress={handleSaveDescription}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{patching ? 'Saving' : 'Save'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={patching}
                  onPress={() => {
                    setDescriptionDraft(issue?.description || '');
                    setEditingDescription(false);
                  }}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <Text style={issue?.description ? styles.descriptionText : styles.placeholderText}>
              {issue?.description || 'No description'}
            </Text>
          )}
        </View>

        <View style={styles.section}>
          <CriteriaList
            description={issue?.description || ''}
            disabled={patching || editingDescription}
            onChange={(nextDescription) => patchIssue({ description: nextDescription })}
          />
        </View>

        <View style={styles.card}>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={patching}
            onPress={() => setActivePicker('status')}
            style={styles.metaRow}
          >
            <Text style={styles.metaLabel}>Status</Text>
            <View style={styles.metaValueRow}>
              <StatusPill status={currentStatus} />
              <ChevronDown color={colors.textMuted} size={14} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            accessibilityRole="button"
            disabled={patching}
            onPress={() => setActivePicker('priority')}
            style={styles.metaRow}
          >
            <Text style={styles.metaLabel}>Priority</Text>
            <View style={styles.metaValueRow}>
              <PriorityBadge priority={issue?.priority} />
              <ChevronDown color={colors.textMuted} size={14} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            accessibilityRole="button"
            disabled={patching}
            onPress={() => setActivePicker('assignee')}
            style={styles.metaRow}
          >
            <Text style={styles.metaLabel}>Assignee</Text>
            <View style={styles.metaValueRow}>
              <Text numberOfLines={1} style={styles.metaValue}>
                {currentAssigneeName}
              </Text>
              <ChevronDown color={colors.textMuted} size={14} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            accessibilityRole="button"
            disabled={patching}
            onPress={() => setActivePicker('project')}
            style={styles.metaRow}
          >
            <Text style={styles.metaLabel}>Project</Text>
            <View style={styles.metaValueRow}>
              <Text numberOfLines={1} style={styles.metaValue}>
                {currentProjectName}
              </Text>
              <ChevronDown color={colors.textMuted} size={14} />
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            accessibilityRole="button"
            disabled={patching}
            onPress={() => setActivePicker('labels')}
            style={styles.metaRow}
          >
            <Text style={styles.metaLabel}>Labels</Text>
            <View style={styles.metaValueRow}>
              <Text numberOfLines={1} style={styles.metaValue}>
                {currentLabelNames}
              </Text>
              <ChevronDown color={colors.textMuted} size={14} />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderLeft}>
              <GitBranch color={colors.textSecondary} size={16} />
              <Text style={styles.cardHeaderTitle}>GitHub</Text>
            </View>
            {linksError ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => loadLinks(activeIssueId)}
                style={styles.inlineLinkButton}
              >
                <RefreshCw color={colors.textSecondary} size={14} />
                <Text style={styles.inlineLinkText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {linksLoading ? (
            <View style={styles.inlineLoader}>
              <ActivityIndicator color={colors.accent} size="small" />
              <Text style={styles.mutedText}>Loading GitHub link</Text>
            </View>
          ) : linksError ? (
            <Text style={styles.errorText}>{linksError}</Text>
          ) : githubLink && ghView?.restricted ? (
            <View style={styles.restrictedNotice}>
              <Lock color={colors.textMuted} size={14} />
              <Text style={styles.restrictedText}>
                Linked to a restricted private repository. Details are hidden for your account.
              </Text>
            </View>
          ) : githubLink && ghView ? (
            <View style={styles.githubBody}>
              <View style={styles.githubTopRow}>
                <Text style={styles.githubId}>{ghView.externalId || ghView.label}</Text>
                <View
                  style={[
                    styles.syncBadge,
                    ghView.hasError ? styles.syncBadgeError : styles.syncBadgeOk,
                  ]}
                >
                  <Text
                    style={[
                      styles.syncBadgeText,
                      ghView.hasError ? styles.syncBadgeTextError : styles.syncBadgeTextOk,
                    ]}
                  >
                    {ghView.hasError ? 'Sync failed' : 'Synced'}
                  </Text>
                </View>
              </View>

              {ghView.errorMessage ? (
                <Text style={styles.errorText}>{ghView.errorMessage}</Text>
              ) : null}
              {githubActionError ? <Text style={styles.errorText}>{githubActionError}</Text> : null}

              <View style={styles.githubActions}>
                {ghView.canOpen ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={handleOpenGithubUrl}
                    style={styles.secondaryButton}
                  >
                    <ExternalLink color={colors.textPrimary} size={14} />
                    <Text style={styles.secondaryButtonText}>Open on GitHub</Text>
                  </TouchableOpacity>
                ) : null}
                {ghView.canRetry ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={githubActionLoading}
                    onPress={handleRetryGithubSync}
                    style={styles.primaryButton}
                  >
                    <RefreshCw color={colors.onAccent} size={14} />
                    <Text style={styles.primaryButtonText}>
                      {githubActionLoading ? 'Retrying' : 'Retry sync'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : publishMeta?.canPublish ? (
            <View style={styles.githubBody}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setActivePicker('githubRepo')}
                style={styles.repoPicker}
              >
                <Text numberOfLines={1} style={styles.metaValue}>
                  {selectedGithubRepo || 'Select repository'}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </TouchableOpacity>

              {githubActionError ? <Text style={styles.errorText}>{githubActionError}</Text> : null}

              <TouchableOpacity
                accessibilityRole="button"
                disabled={!selectedGithubRepo || githubActionLoading}
                onPress={handlePushToGithub}
                style={[
                  styles.primaryButton,
                  (!selectedGithubRepo || githubActionLoading) && styles.buttonDisabled,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {githubActionLoading ? 'Pushing' : 'Push to GitHub'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.placeholderText}>No GitHub link</Text>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderLeft}>
              <MessageSquare color={colors.textSecondary} size={16} />
              <Text style={styles.cardHeaderTitle}>Comments</Text>
              <Text style={styles.countText}>{comments.length}</Text>
            </View>
            {commentsError ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => loadComments(activeIssueId)}
                style={styles.inlineLinkButton}
              >
                <RefreshCw color={colors.textSecondary} size={14} />
                <Text style={styles.inlineLinkText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {commentActionError ? <Text style={styles.errorText}>{commentActionError}</Text> : null}

          {commentsLoading ? (
            <View style={styles.inlineLoader}>
              <ActivityIndicator color={colors.accent} size="small" />
              <Text style={styles.mutedText}>Loading comments</Text>
            </View>
          ) : commentsError ? (
            <Text style={styles.errorText}>{commentsError}</Text>
          ) : comments.length === 0 ? (
            <Text style={styles.placeholderText}>No comments yet</Text>
          ) : (
            <View style={styles.commentList}>
              {comments.map((comment) => {
                const commentId = idOf(comment);
                const isDeleted = Boolean(comment?.isDeleted);
                const authorId = idOf(comment?.authorId) ?? idOf(comment?.author);
                const canMutate =
                  !isDeleted && (String(authorId) === String(user?.id) || canAdminWorkspace);
                const isEditing = editingCommentId && String(editingCommentId) === String(commentId);
                const authorName = comment?.author?.name || comment?.author?.email || 'Member';

                return (
                  <View key={String(commentId)} style={styles.commentItem}>
                    <View style={styles.commentHeader}>
                      <Text style={styles.commentAuthor}>{authorName}</Text>
                      <Text style={styles.timestamp}>{formatTimestamp(comment?.createdAt)}</Text>
                    </View>

                    {isEditing ? (
                      <View style={styles.editBlock}>
                        <TextInput
                          value={editingCommentDraft}
                          onChangeText={setEditingCommentDraft}
                          multiline
                          style={styles.commentInput}
                          placeholderTextColor={colors.textMuted}
                        />
                        <View style={styles.editActions}>
                          <TouchableOpacity
                            accessibilityRole="button"
                            disabled={mutatingCommentId === commentId}
                            onPress={() => handleSaveCommentEdit(commentId)}
                            style={styles.primaryButton}
                          >
                            <Text style={styles.primaryButtonText}>Save</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={() => {
                              setEditingCommentId(null);
                              setEditingCommentDraft('');
                            }}
                            style={styles.secondaryButton}
                          >
                            <Text style={styles.secondaryButtonText}>Cancel</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <Text style={isDeleted ? styles.deletedCommentBody : styles.commentBody}>
                        {comment?.body || ''}
                      </Text>
                    )}

                    {canMutate && !isEditing ? (
                      <View style={styles.commentActions}>
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={() => {
                            setEditingCommentId(commentId);
                            setEditingCommentDraft(comment?.body || '');
                          }}
                          style={styles.commentActionButton}
                        >
                          <Text style={styles.commentActionText}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          accessibilityRole="button"
                          disabled={mutatingCommentId === commentId}
                          onPress={() => handleDeleteComment(commentId)}
                          style={styles.commentActionButton}
                        >
                          <Text style={styles.commentDeleteText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.divider} />

          <View style={styles.composer}>
            <TextInput
              value={commentDraft}
              onChangeText={setCommentDraft}
              placeholder="Write a comment"
              placeholderTextColor={colors.textMuted}
              multiline
              style={styles.commentInput}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Post comment"
              disabled={!commentDraft.trim() || submittingComment}
              onPress={handleSubmitComment}
              style={[
                styles.sendButton,
                (!commentDraft.trim() || submittingComment) && styles.buttonDisabled,
              ]}
            >
              {submittingComment ? (
                <ActivityIndicator color={colors.onAccent} size="small" />
              ) : (
                <Send color={colors.onAccent} size={16} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setActivitiesExpanded((prev) => !prev)}
              style={styles.cardHeaderLeft}
            >
              {activitiesExpanded ? (
                <ChevronDown color={colors.textSecondary} size={16} />
              ) : (
                <ChevronRight color={colors.textSecondary} size={16} />
              )}
              <Text style={styles.cardHeaderTitle}>Activity</Text>
              <Text style={styles.countText}>{activities.length}</Text>
            </TouchableOpacity>
            {activitiesError ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => loadActivities(activeIssueId)}
                style={styles.inlineLinkButton}
              >
                <RefreshCw color={colors.textSecondary} size={14} />
                <Text style={styles.inlineLinkText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {activitiesExpanded ? (
            activitiesLoading ? (
              <View style={styles.inlineLoader}>
                <ActivityIndicator color={colors.accent} size="small" />
                <Text style={styles.mutedText}>Loading activity</Text>
              </View>
            ) : activitiesError ? (
              <Text style={styles.errorText}>{activitiesError}</Text>
            ) : activities.length === 0 ? (
              <Text style={styles.placeholderText}>No activity recorded</Text>
            ) : (
              <View style={styles.activityList}>
                {activities.map((activity, index) => (
                  <View key={String(idOf(activity) || index)} style={styles.activityRow}>
                    <View style={styles.activityDot} />
                    <View style={styles.activityContent}>
                      <Text style={styles.activityText}>{formatActivityMessage(activity)}</Text>
                      <Text style={styles.timestamp}>{formatTimestamp(activity?.createdAt)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )
          ) : null}
        </View>
      </ScrollView>

      <PickerSheet
        visible={activePicker === 'status'}
        title="Status"
        options={statusOptions}
        value={currentStatus?.name}
        onCommit={(nextStatus) => {
          setActivePicker(null);
          if (nextStatus && nextStatus !== currentStatus?.name) {
            patchIssue({ status: nextStatus }, { optimistic: { status: nextStatus } });
          }
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'priority'}
        title="Priority"
        options={priorityOptions}
        value={issue?.priority}
        onCommit={(nextPriority) => {
          setActivePicker(null);
          if (nextPriority && nextPriority !== issue?.priority) {
            patchIssue({ priority: nextPriority }, { optimistic: { priority: nextPriority } });
          }
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'assignee'}
        title="Assignee"
        options={memberOptions}
        value={currentAssigneeId}
        allowClear
        clearLabel="Unassigned"
        onCommit={(nextAssigneeId) => {
          setActivePicker(null);
          const normalized = nextAssigneeId || null;
          if (normalized !== currentAssigneeId) {
            const matched = memberOptions.find((m) => String(m.value) === String(normalized));
            patchIssue(
              { assigneeId: normalized },
              {
                optimistic: {
                  assigneeId: normalized,
                  assignee: normalized ? { id: normalized, name: matched?.label } : null,
                },
              }
            );
          }
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'project'}
        title="Project"
        options={projectOptions}
        value={currentProjectId}
        allowClear
        clearLabel="No project"
        onCommit={(nextProjectId) => {
          setActivePicker(null);
          const normalized = nextProjectId || null;
          if (normalized !== currentProjectId) {
            const matched = projectOptions.find((p) => String(p.value) === String(normalized));
            patchIssue(
              { projectId: normalized },
              {
                optimistic: {
                  projectId: normalized,
                  project: normalized ? { id: normalized, name: matched?.label } : null,
                },
              }
            );
          }
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'labels'}
        title="Labels"
        options={labelOptions}
        value={currentLabelIds}
        multiple
        allowClear
        clearLabel="Clear labels"
        onCommit={(nextIds) => {
          setActivePicker(null);
          const normalized = Array.isArray(nextIds) ? nextIds.filter(Boolean) : [];
          patchIssue({ labelIds: normalized }, { optimistic: { labelIds: normalized } });
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'githubRepo'}
        title="GitHub repository"
        options={repoPickerOptions}
        value={selectedGithubRepo}
        onCommit={(nextRepo) => {
          setActivePicker(null);
          if (nextRepo) setSelectedGithubRepo(String(nextRepo));
        }}
        onClose={() => setActivePicker(null)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const useAccentFill = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const cardBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;
  const cardRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 16 : isSky ? 24 : isInk ? 16 : radii.xl;
  const cardBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1;
  const cardBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1;
  const cardBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 3 : isSky ? 0 : 1;
  const buttonRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.lg;
  const buttonBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : isLagoon ? colors.border : 'transparent';
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isSky ? 16 : isInk ? 10 : radii.md;
  const bannerRadius = isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : radii.lg;

  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: isRetro
      ? colors.headerBg
      : isSky
        ? colors.background
        : colors.surface,
    borderBottomWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
    borderBottomColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
    gap: spacing.sm,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: isRetro ? 18 : isSky ? 18 : 15,
    fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
    fontFamily: fonts.heading,
  },
  headerSpacer: {
    width: minTouchTarget,
  },
  backButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.md,
    backgroundColor: isSky ? colors.surface : colors.surfaceHover,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
    borderRightWidth: isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
    borderBottomWidth: isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
    borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
  },
  iconActionButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.md,
    backgroundColor: isSky ? colors.surface : colors.surfaceHover,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
    borderRightWidth: isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
    borderBottomWidth: isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
    borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
  },
  identifierBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceHover,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: cardBorderColor,
  },
  identifierText: {
    ...numericText,
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  mutedText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: bannerRadius,
    backgroundColor: colors.surface,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: colors.warning,
  },
  warningBannerText: {
    flex: 1,
    color: colors.warning,
    fontSize: 13,
    lineHeight: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: bannerRadius,
    backgroundColor: colors.surface,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: colors.danger,
  },
  errorBannerText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
  },
  dismissText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: isRetro ? colors.accent : isSky ? colors.textPrimary : colors.textSecondary,
    fontSize: isRetro ? 16 : isSky ? 14 : 13,
    fontWeight: fonts.heading ? '400' : isSky ? '700' : '500',
    fontFamily: fonts.heading,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: fonts.heading ? '400' : '600',
    fontFamily: fonts.heading,
    lineHeight: 28,
  },
  titleInput: {
    minHeight: 56,
    padding: spacing.md,
    borderRadius: inputRadius,
    backgroundColor: colors.surface,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: colors.accent,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: fonts.semibold ? '400' : '500',
    fontFamily: fonts.semibold,
  },
  descriptionText: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 22,
    fontFamily: fonts.body,
  },
  descriptionInput: {
    minHeight: 120,
    padding: spacing.md,
    borderRadius: inputRadius,
    backgroundColor: colors.surface,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: colors.accent,
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.body,
  },
  placeholderText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  editBlock: {
    gap: spacing.sm,
  },
  editActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: buttonRadius,
    backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
    borderWidth: buttonBorderWidth,
    borderRightWidth: buttonBorderRightWidth,
    borderBottomWidth: buttonBorderBottomWidth,
    borderColor: buttonBorderColor,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: fonts.semibold ? '400' : useAccentFill ? '600' : '500',
    fontFamily: isRetro ? fonts.heading : fonts.semibold,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: buttonRadius,
    backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surfaceHover,
    borderWidth: isSky ? 0 : isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderRightWidth: isSky ? 0 : isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1,
    borderBottomWidth: isSky ? 0 : isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1,
    borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
  },
  secondaryButtonText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: fonts.semibold ? '400' : '500',
    fontFamily: isRetro ? fonts.heading : fonts.semibold,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: cardBorderWidth,
    borderRightWidth: cardBorderRightWidth,
    borderBottomWidth: cardBorderBottomWidth,
    borderColor: cardBorderColor,
    borderRadius: cardRadius,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardHeaderTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
    fontFamily: fonts.heading,
  },
  countText: {
    ...numericText,
    color: colors.textMuted,
    fontSize: 12,
  },
  inlineLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
  },
  inlineLinkText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    gap: spacing.md,
  },
  metaLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  metaValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '68%',
  },
  metaValue: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  inlineLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  restrictedNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceHover,
    borderWidth: 1,
    borderColor: colors.border,
  },
  restrictedText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  githubBody: {
    gap: spacing.sm,
  },
  githubTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  githubId: {
    ...numericText,
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  syncBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  syncBadgeOk: {
    backgroundColor: colors.surfaceHover,
    borderColor: colors.success,
  },
  syncBadgeError: {
    backgroundColor: colors.surfaceHover,
    borderColor: colors.danger,
  },
  syncBadgeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  syncBadgeTextOk: {
    color: colors.success,
  },
  syncBadgeTextError: {
    color: colors.danger,
  },
  githubActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  repoPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceHover,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  commentList: {
    gap: spacing.md,
  },
  commentItem: {
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceHover,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  commentAuthor: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  timestamp: {
    ...numericText,
    color: colors.textMuted,
    fontSize: 11,
  },
  commentBody: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.body,
  },
  deletedCommentBody: {
    color: colors.textMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  commentActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  commentActionButton: {
    minHeight: 32,
    justifyContent: 'center',
  },
  commentActionText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  commentDeleteText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '500',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  commentInput: {
    flex: 1,
    minHeight: minTouchTarget,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: inputRadius,
    backgroundColor: colors.background,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: cardBorderColor,
    color: colors.textPrimary,
    fontSize: 14,
  },
  sendButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: buttonRadius,
    backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
    borderWidth: buttonBorderWidth,
    borderRightWidth: buttonBorderRightWidth,
    borderBottomWidth: buttonBorderBottomWidth,
    borderColor: buttonBorderColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityList: {
    gap: spacing.md,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    marginTop: 6,
  },
  activityContent: {
    flex: 1,
    gap: 2,
  },
  activityText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  });
}
