import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertCircle, ArrowLeft, ChevronDown, GitBranch } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { PickerSheet } from '../../components/PickerSheet.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import {
  assignableMembers,
  githubPublishOptions,
  idOf,
  labelsForTeam,
  PRIORITY_META,
  PRIORITY_OPTIONS,
  statusesForTeam,
} from '../../lib/issues.js';
import { minTouchTarget, radii, spacing, useTheme } from '../../lib/theme.js';

export default function NewIssueScreen() {
  const router = useRouter();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );
  const { apiClient } = useAuth();
  const {
    workspaceId,
    workspace,
    teams,
    members,
    labels,
    projects,
    loadingWorkspaces,
    teamsReady,
    fetchError,
    retry,
  } = useWorkspace();

  // Bind draft to the workspace once workspace loading finishes so mismatched workspaces lock the form.
  const [originWorkspaceId, setOriginWorkspaceId] = useState(null);
  const workspaceIdRef = useRef(workspaceId ? String(workspaceId) : null);

  useEffect(() => {
    workspaceIdRef.current = workspaceId ? String(workspaceId) : null;
  }, [workspaceId]);

  useEffect(() => {
    if (originWorkspaceId) return;
    if (!loadingWorkspaces && workspaceId) {
      setOriginWorkspaceId(String(workspaceId));
    }
  }, [loadingWorkspaces, originWorkspaceId, workspaceId]);

  const workspaceMismatch = Boolean(
    originWorkspaceId && (!workspaceId || String(workspaceId) !== originWorkspaceId)
  );
  const workspaceReady = Boolean(originWorkspaceId && !workspaceMismatch);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [teamId, setTeamId] = useState(null);
  const [status, setStatus] = useState(null);
  const [priority, setPriority] = useState('medium');
  const [assigneeId, setAssigneeId] = useState(null);
  const [projectId, setProjectId] = useState(null);
  const [labelIds, setLabelIds] = useState([]);

  const [integration, setIntegration] = useState(null);
  const [syncToGithub, setSyncToGithub] = useState(false);
  const [githubRepo, setGithubRepo] = useState(null);
  const publishDefaultAppliedRef = useRef(false);

  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [error, setError] = useState(null);
  const [uncertainOutcome, setUncertainOutcome] = useState(false);

  const [activePicker, setActivePicker] = useState(null);
  // 'team' | 'status' | 'priority' | 'assignee' | 'project' | 'labels' | 'githubRepo' | null

  // Fetch GitHub integration for the originating workspace.
  useEffect(() => {
    if (!originWorkspaceId) return;
    let active = true;
    apiClient
      .get(`/workspaces/${encodeURIComponent(originWorkspaceId)}/integrations/github`)
      .then((res) => {
        if (!active) return;
        setIntegration(res?.integration ?? null);
      })
      .catch(() => {
        if (!active) return;
        setIntegration(null);
      });
    return () => {
      active = false;
    };
  }, [apiClient, originWorkspaceId]);

  const publishMeta = useMemo(
    () => githubPublishOptions(integration, workspace?.role, 'create'),
    [integration, workspace?.role]
  );

  // Apply defaultOn once when eligible options arrive; never overwrite later user choices.
  useEffect(() => {
    if (publishDefaultAppliedRef.current) return;
    if (!publishMeta?.canPublish) return;
    publishDefaultAppliedRef.current = true;
    setSyncToGithub(Boolean(publishMeta.defaultOn));
    if (publishMeta.repos?.length > 0) {
      const first = publishMeta.repos[0];
      setGithubRepo(typeof first === 'string' ? first : first?.fullName || first?.value || null);
    }
  }, [publishMeta]);

  const validTeam = useMemo(() => {
    if (!workspaceReady || !teamsReady || !Array.isArray(teams) || teams.length === 0) return null;
    if (teamId) {
      const match = teams.find((t) => String(idOf(t)) === String(teamId));
      if (match) return match;
    }
    return null;
  }, [teamId, teams, teamsReady, workspaceReady]);

  // Select the first team once teams are ready if none is selected yet.
  useEffect(() => {
    if (!workspaceReady || !teamsReady || teams.length === 0) return;
    if (!teamId || !teams.some((t) => String(idOf(t)) === String(teamId))) {
      setTeamId(idOf(teams[0]));
    }
  }, [teamId, teams, teamsReady, workspaceReady]);

  const statusOptions = useMemo(
    () =>
      statusesForTeam(validTeam).map((item) => ({
        value: item.name,
        label: item.name,
        color: item.color,
      })),
    [validTeam]
  );

  // Revalidate team-dependent fields when the selected team changes.
  useEffect(() => {
    if (statusOptions.length === 0) return;
    const validStatusValues = statusOptions.map((o) => String(o.value));
    if (!status || !validStatusValues.includes(String(status))) {
      setStatus(statusOptions[0].value);
    }
  }, [status, statusOptions]);

  const teamLabels = useMemo(() => labelsForTeam(labels, idOf(validTeam)), [labels, validTeam]);

  useEffect(() => {
    if (labelIds.length === 0) return;
    const allowed = new Set(teamLabels.map((l) => String(idOf(l))));
    const next = labelIds.filter((id) => allowed.has(String(id)));
    if (next.length !== labelIds.length) {
      setLabelIds(next);
    }
  }, [labelIds, teamLabels]);

  const teamOptions = useMemo(
    () =>
      teams.map((team) => ({
        value: idOf(team),
        label: team.key ? `${team.key} · ${team.name}` : team.name || 'Team',
      })),
    [teams]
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

  const memberOptions = useMemo(
    () =>
      assignableMembers(members, idOf(validTeam), assigneeId).map((member) => {
        const memberUser = member.user ?? member;
        return {
          value: idOf(memberUser) || idOf(member),
          label: memberUser.name || memberUser.email || 'Member',
          subtitle: memberUser.email || undefined,
        };
      }),
    [assigneeId, members, validTeam]
  );

  const projectOptions = useMemo(
    () =>
      projects.map((project) => ({
        value: idOf(project),
        label: project.name || 'Project',
      })),
    [projects]
  );

  const labelOptions = useMemo(
    () =>
      teamLabels.map((label) => ({
        value: idOf(label),
        label: label.name || 'Label',
      })),
    [teamLabels]
  );

  const repoOptions = useMemo(
    () =>
      (publishMeta?.repos || []).map((repo) => {
        if (typeof repo === 'string') return { value: repo, label: repo };
        const value = repo.fullName || repo.value || repo.name;
        return { value, label: repo.label || value };
      }),
    [publishMeta]
  );

  const selectedTeamLabel = validTeam
    ? validTeam.key
      ? `${validTeam.key} · ${validTeam.name}`
      : validTeam.name
    : teamsReady
      ? 'Select team'
      : 'Loading teams';

  const selectedStatusLabel = useMemo(() => {
    const match = statusOptions.find((o) => String(o.value) === String(status));
    return match?.label || status || 'Default';
  }, [status, statusOptions]);

  const selectedPriorityLabel = PRIORITY_META[priority]?.label || priority || 'Medium';

  const selectedAssigneeLabel = useMemo(() => {
    if (!assigneeId) return 'Unassigned';
    const match = memberOptions.find((m) => String(m.value) === String(assigneeId));
    return match?.label || 'Assigned';
  }, [assigneeId, memberOptions]);

  const selectedProjectLabel = useMemo(() => {
    if (!projectId) return 'None';
    const match = projectOptions.find((p) => String(p.value) === String(projectId));
    return match?.label || 'Project';
  }, [projectId, projectOptions]);

  const selectedLabelsText = useMemo(() => {
    if (labelIds.length === 0) return 'None';
    const lookup = new Map(labelOptions.map((opt) => [String(opt.value), opt.label]));
    return labelIds
      .map((id) => lookup.get(String(id)))
      .filter(Boolean)
      .join(', ');
  }, [labelIds, labelOptions]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  const handleSubmit = useCallback(async () => {
    if (submitLockRef.current) return;

    if (!originWorkspaceId || workspaceIdRef.current !== originWorkspaceId) {
      setError('Workspace changed while drafting. Go back and open New issue in the active workspace.');
      return;
    }
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Enter a title for this issue.');
      return;
    }
    if (trimmedTitle.length > 250) {
      setError('Title must be 250 characters or fewer.');
      return;
    }
    if (!teamsReady || !validTeam) {
      setError('Select an available team before creating the issue.');
      return;
    }
    if (publishMeta?.canPublish && syncToGithub && !githubRepo) {
      setError('Select a GitHub repository or turn off Publish to GitHub.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);
    setUncertainOutcome(false);

    const payload = {
      title: trimmedTitle,
    };
    if (description.trim()) payload.description = description;
    if (status) payload.status = status;
    if (priority) payload.priority = priority;
    if (assigneeId) payload.assigneeId = assigneeId;
    if (projectId) payload.projectId = projectId;
    if (labelIds.length > 0) payload.labelIds = labelIds;
    if (publishMeta?.canPublish && syncToGithub && githubRepo) {
      payload.syncToGithub = true;
      payload.githubRepo = githubRepo;
    }

    try {
      const res = await apiClient.post(
        `/teams/${encodeURIComponent(idOf(validTeam))}/issues`,
        payload
      );
      const created = res?.issue ?? res;
      const createdId = idOf(created);

      if (workspaceIdRef.current !== originWorkspaceId) {
        return;
      }

      if (!createdId) {
        router.replace('/(tabs)');
        return;
      }

      if (created?.githubSyncFailed === true) {
        router.replace({
          pathname: '/issues/[id]',
          params: {
            id: String(createdId),
            workspaceId: String(originWorkspaceId || ''),
            syncWarning: '1',
          },
        });
        return;
      }

      router.replace({
        pathname: '/issues/[id]',
        params: {
          id: String(createdId),
          workspaceId: String(originWorkspaceId || ''),
        },
      });
    } catch (err) {
      if (err?.code === 'TIMEOUT') {
        setUncertainOutcome(true);
        setError(
          'Request timed out. The issue may have been created. Check the Issues list before resubmitting.'
        );
      } else if (err?.status === 403) {
        setError(
          err?.message || 'Permission denied. The issue was not saved. Review your options and try again.'
        );
      } else {
        setError(err?.message || 'Unable to create issue.');
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }, [
    apiClient,
    assigneeId,
    description,
    githubRepo,
    labelIds,
    originWorkspaceId,
    priority,
    projectId,
    publishMeta?.canPublish,
    router,
    status,
    syncToGithub,
    teamsReady,
    title,
    validTeam,
  ]);

  const formDisabled = !workspaceReady || submitting;
  const submitDisabled = formDisabled || !title.trim() || !teamsReady || !validTeam;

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
        <Text style={styles.headerTitle}>New issue</Text>
        <TouchableOpacity
          accessibilityRole="button"
          disabled={submitDisabled}
          onPress={handleSubmit}
          style={[styles.createHeaderButton, submitDisabled && styles.buttonDisabled]}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onAccent} size="small" />
          ) : (
            <Text style={styles.createHeaderText}>Create</Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {workspaceMismatch ? (
            <View style={styles.warningBanner}>
              <AlertCircle color={colors.warning} size={16} />
              <Text style={styles.warningText}>
                Workspace changed while drafting. Go back and open New issue in the active
                workspace.
              </Text>
            </View>
          ) : fetchError?.teams ? (
            <View style={styles.warningBanner}>
              <AlertCircle color={colors.warning} size={16} />
              <Text style={styles.warningText}>{fetchError.teams}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => retry('teams')}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : !teamsReady ? (
            <View style={styles.infoBanner}>
              <ActivityIndicator color={colors.accent} size="small" />
              <Text style={styles.infoText}>Loading teams. You can keep drafting this issue.</Text>
            </View>
          ) : null}

          {error ? (
            <View style={uncertainOutcome ? styles.warningBanner : styles.errorBanner}>
              <AlertCircle
                color={uncertainOutcome ? colors.warning : colors.danger}
                size={16}
              />
              <Text style={uncertainOutcome ? styles.warningText : styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              editable={!formDisabled}
              placeholder="Concise summary of the task"
              placeholderTextColor={colors.textMuted}
              maxLength={250}
              style={styles.input}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              editable={!formDisabled}
              placeholder="Details, context, or acceptance criteria"
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              style={styles.textArea}
            />
          </View>

          <View style={styles.card}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={formDisabled || !teamsReady || teamOptions.length === 0}
              onPress={() => setActivePicker('team')}
              style={styles.row}
            >
              <Text style={styles.rowLabel}>Team</Text>
              <View style={styles.rowValueWrap}>
                <Text numberOfLines={1} style={styles.rowValue}>
                  {selectedTeamLabel}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              accessibilityRole="button"
              disabled={formDisabled}
              onPress={() => setActivePicker('status')}
              style={styles.row}
            >
              <Text style={styles.rowLabel}>Status</Text>
              <View style={styles.rowValueWrap}>
                <Text numberOfLines={1} style={styles.rowValue}>
                  {selectedStatusLabel}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              accessibilityRole="button"
              disabled={formDisabled}
              onPress={() => setActivePicker('priority')}
              style={styles.row}
            >
              <Text style={styles.rowLabel}>Priority</Text>
              <View style={styles.rowValueWrap}>
                <Text numberOfLines={1} style={styles.rowValue}>
                  {selectedPriorityLabel}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              accessibilityRole="button"
              disabled={formDisabled}
              onPress={() => setActivePicker('assignee')}
              style={styles.row}
            >
              <Text style={styles.rowLabel}>Assignee</Text>
              <View style={styles.rowValueWrap}>
                <Text numberOfLines={1} style={styles.rowValue}>
                  {selectedAssigneeLabel}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              accessibilityRole="button"
              disabled={formDisabled}
              onPress={() => setActivePicker('project')}
              style={styles.row}
            >
              <Text style={styles.rowLabel}>Project</Text>
              <View style={styles.rowValueWrap}>
                <Text numberOfLines={1} style={styles.rowValue}>
                  {selectedProjectLabel}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </View>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              accessibilityRole="button"
              disabled={formDisabled}
              onPress={() => setActivePicker('labels')}
              style={styles.row}
            >
              <Text style={styles.rowLabel}>Labels</Text>
              <View style={styles.rowValueWrap}>
                <Text numberOfLines={1} style={styles.rowValue}>
                  {selectedLabelsText}
                </Text>
                <ChevronDown color={colors.textMuted} size={14} />
              </View>
            </TouchableOpacity>
          </View>

          {publishMeta?.canPublish ? (
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={styles.githubLabelWrap}>
                  <GitBranch color={colors.textSecondary} size={16} />
                  <Text style={styles.rowLabelPrimary}>Publish to GitHub</Text>
                </View>
                <Switch
                  value={syncToGithub}
                  disabled={formDisabled}
                  onValueChange={setSyncToGithub}
                  trackColor={{ false: colors.surfaceActive, true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {syncToGithub ? (
                <>
                  <View style={styles.divider} />
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={formDisabled}
                    onPress={() => setActivePicker('githubRepo')}
                    style={styles.row}
                  >
                    <Text style={styles.rowLabel}>Repository</Text>
                    <View style={styles.rowValueWrap}>
                      <Text numberOfLines={1} style={styles.rowValue}>
                        {githubRepo || 'Select repository'}
                      </Text>
                      <ChevronDown color={colors.textMuted} size={14} />
                    </View>
                  </TouchableOpacity>
                </>
              ) : null}
            </View>
          ) : null}

          <TouchableOpacity
            accessibilityRole="button"
            disabled={submitDisabled}
            onPress={handleSubmit}
            style={[styles.submitButton, submitDisabled && styles.buttonDisabled]}
          >
            {submitting ? (
              <ActivityIndicator color={colors.onAccent} size="small" />
            ) : (
              <Text style={styles.submitButtonText}>Create issue</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet
        visible={activePicker === 'team'}
        title="Team"
        options={teamOptions}
        value={idOf(validTeam)}
        onCommit={(nextTeamId) => {
          setActivePicker(null);
          if (!nextTeamId) return;
          setTeamId(nextTeamId);
          if (assigneeId) {
            const stillAssignable = assignableMembers(members, nextTeamId, null).some((member) => {
              const memberUser = member.user ?? member;
              const memberId = idOf(memberUser) || idOf(member);
              return String(memberId) === String(assigneeId);
            });
            if (!stillAssignable) {
              setAssigneeId(null);
            }
          }
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'status'}
        title="Status"
        options={statusOptions}
        value={status}
        onCommit={(nextStatus) => {
          setActivePicker(null);
          if (nextStatus) setStatus(nextStatus);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'priority'}
        title="Priority"
        options={priorityOptions}
        value={priority}
        onCommit={(nextPriority) => {
          setActivePicker(null);
          if (nextPriority) setPriority(nextPriority);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'assignee'}
        title="Assignee"
        options={memberOptions}
        value={assigneeId}
        allowClear
        clearLabel="Unassigned"
        searchable
        searchPlaceholder="Search members"
        onCommit={(nextAssigneeId) => {
          setActivePicker(null);
          setAssigneeId(nextAssigneeId || null);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'project'}
        title="Project"
        options={projectOptions}
        value={projectId}
        allowClear
        clearLabel="No project"
        onCommit={(nextProjectId) => {
          setActivePicker(null);
          setProjectId(nextProjectId || null);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'labels'}
        title="Labels"
        options={labelOptions}
        value={labelIds}
        multiple
        allowClear
        clearLabel="Clear labels"
        onCommit={(nextIds) => {
          setActivePicker(null);
          setLabelIds(Array.isArray(nextIds) ? nextIds.filter(Boolean) : []);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'githubRepo'}
        title="GitHub repository"
        options={repoOptions}
        value={githubRepo}
        onCommit={(nextRepo) => {
          setActivePicker(null);
          if (nextRepo) setGithubRepo(String(nextRepo));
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
  const inputBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1;
  const inputBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1;
  const inputBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1;
  const bannerRadius = isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : radii.lg;

  return StyleSheet.create({
  flex: {
    flex: 1,
  },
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
  createHeaderButton: {
    minWidth: 72,
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: buttonRadius,
    backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
    borderWidth: buttonBorderWidth,
    borderRightWidth: buttonBorderRightWidth,
    borderBottomWidth: buttonBorderBottomWidth,
    borderColor: buttonBorderColor,
  },
  createHeaderText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: fonts.semibold ? '400' : useAccentFill ? '600' : '500',
    fontFamily: isRetro ? fonts.heading : fonts.semibold,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: bannerRadius,
    backgroundColor: colors.surface,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: cardBorderColor,
  },
  infoText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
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
  warningText: {
    flex: 1,
    color: colors.warning,
    fontSize: 13,
    lineHeight: 18,
  },
  retryText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: bannerRadius,
    backgroundColor: colors.surface,
    borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
    borderColor: colors.danger,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: fonts.semibold ? '400' : '500',
    fontFamily: fonts.semibold,
  },
  input: {
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: inputRadius,
    backgroundColor: colors.surface,
    borderWidth: inputBorderWidth,
    borderRightWidth: inputBorderRightWidth,
    borderBottomWidth: inputBorderBottomWidth,
    borderColor: cardBorderColor,
    color: colors.textPrimary,
    fontSize: 15,
    fontFamily: fonts.body,
  },
  textArea: {
    minHeight: 120,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: inputRadius,
    backgroundColor: colors.surface,
    borderWidth: inputBorderWidth,
    borderRightWidth: inputBorderRightWidth,
    borderBottomWidth: inputBorderBottomWidth,
    borderColor: cardBorderColor,
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.body,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: cardBorderWidth,
    borderRightWidth: cardBorderRightWidth,
    borderBottomWidth: cardBorderBottomWidth,
    borderColor: cardBorderColor,
    borderRadius: cardRadius,
    padding: spacing.md,
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTouchTarget,
    gap: spacing.md,
  },
  rowLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  rowLabelPrimary: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  rowValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '68%',
  },
  rowValue: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  githubLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  submitButton: {
    minHeight: minTouchTarget,
    borderRadius: buttonRadius,
    backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
    borderWidth: buttonBorderWidth,
    borderRightWidth: buttonBorderRightWidth,
    borderBottomWidth: buttonBorderBottomWidth,
    borderColor: buttonBorderColor,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  submitButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: fonts.semibold ? '400' : useAccentFill ? '600' : '500',
    fontFamily: isRetro ? fonts.heading : fonts.semibold,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  });
}
