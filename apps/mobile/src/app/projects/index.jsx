import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Plus,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { PickerSheet } from '../../components/PickerSheet.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { idOf } from '../../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../../lib/theme.js';

const PROJECT_STATUS_OPTIONS = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'canceled', label: 'Canceled' },
];

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  ...PROJECT_STATUS_OPTIONS,
];

function statusLabel(status) {
  const match = PROJECT_STATUS_OPTIONS.find((opt) => opt.value === status);
  return match ? match.label : 'Planned';
}

function statusColor(status, colors) {
  if (status === 'completed') return colors.success;
  if (status === 'in_progress') return colors.warning;
  if (status === 'canceled') return colors.textMuted;
  return colors.accent;
}

export default function ProjectsScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const { workspaceId, teams, retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [teamId, setTeamId] = useState(null);
  const [status, setStatus] = useState('planned');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [activePicker, setActivePicker] = useState(null); // 'team' | 'status' | null

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (Array.isArray(teams) && teams.length > 0 && !teamId) {
      setTeamId(idOf(teams[0]));
    }
  }, [teams, teamId]);

  const loadProjects = useCallback(
    async ({ silent = false } = {}) => {
      if (!workspaceId) {
        setProjects([]);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        const list = await apiClient.get(
          `/workspaces/${encodeURIComponent(workspaceId)}/projects?page=1&limit=100`
        );
        if (!mountedRef.current) return;
        setProjects(Array.isArray(list) ? list : []);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to load projects.');
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiClient, workspaceId]
  );

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadProjects({ silent: true });
  }, [loadProjects]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/settings');
    }
  }, [router]);

  const teamOptions = useMemo(
    () =>
      (Array.isArray(teams) ? teams : []).map((team) => ({
        value: idOf(team),
        label: team.key ? `${team.key} · ${team.name}` : team.name || 'Team',
      })),
    [teams]
  );

  const selectedTeamLabel = useMemo(() => {
    const match = teamOptions.find((t) => String(t.value) === String(teamId));
    return match?.label || 'Select team';
  }, [teamOptions, teamId]);

  const filteredProjects = useMemo(() => {
    if (statusFilter === 'all') return projects;
    return projects.filter((p) => p.status === statusFilter);
  }, [projects, statusFilter]);

  const resetCreateForm = useCallback(() => {
    setName('');
    setDescription('');
    setStatus('planned');
    setCreateError(null);
  }, []);

  const handleCreateProject = useCallback(async () => {
    if (creating || !workspaceId) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setCreateError('Enter a project name.');
      return;
    }
    if (!teamId) {
      setCreateError('Select a team for this project.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const payload = {
        name: trimmedName,
        description: description.trim(),
        teamId,
        status,
      };
      const result = await apiClient.post(
        `/workspaces/${encodeURIComponent(workspaceId)}/projects`,
        payload
      );
      if (!mountedRef.current) return;
      const created = result?.project ?? result;
      if (created && idOf(created)) {
        setProjects((prev) => [created, ...prev]);
      } else {
        await loadProjects({ silent: true });
      }
      if (typeof retry === 'function') retry('projects');
      resetCreateForm();
      setShowCreate(false);
    } catch (err) {
      if (!mountedRef.current) return;
      setCreateError(err?.message || 'Unable to create project.');
    } finally {
      if (mountedRef.current) {
        setCreating(false);
      }
    }
  }, [
    apiClient,
    creating,
    description,
    loadProjects,
    name,
    resetCreateForm,
    retry,
    status,
    teamId,
    workspaceId,
  ]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <RetroDots maskTop />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleBack}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <ArrowLeft size={16} color={colors.textPrimary} strokeWidth={1.75} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Projects
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showCreate ? 'Close create form' : 'New project'}
          onPress={() => {
            setShowCreate((prev) => {
              if (prev) resetCreateForm();
              return !prev;
            });
          }}
          style={({ pressed }) => [styles.headerActionButton, pressed && styles.pressed]}
        >
          {showCreate ? (
            <X size={16} color={colors.onAccent} strokeWidth={2} />
          ) : (
            <Plus size={16} color={colors.onAccent} strokeWidth={2} />
          )}
          <Text style={styles.headerActionText}>{showCreate ? 'Close' : 'New'}</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
            />
          }
        >
          {showCreate ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Create project</Text>
              </View>

              <View style={styles.formBody}>
                {createError ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={14} color={colors.danger} strokeWidth={1.75} />
                    <Text style={styles.errorText}>{createError}</Text>
                  </View>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Name</Text>
                  <TextInput
                    value={name}
                    onChangeText={(text) => {
                      setName(text);
                      if (createError) setCreateError(null);
                    }}
                    placeholder="Project name"
                    placeholderTextColor={colors.textMuted}
                    maxLength={120}
                    accessibilityLabel="Project name"
                    style={styles.input}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Description</Text>
                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Scope and goals"
                    placeholderTextColor={colors.textMuted}
                    maxLength={2000}
                    multiline
                    textAlignVertical="top"
                    accessibilityLabel="Project description"
                    style={styles.textArea}
                  />
                </View>

                <View style={styles.pickerGroup}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={teamOptions.length === 0}
                    onPress={() => setActivePicker('team')}
                    style={({ pressed }) => [styles.pickerRow, pressed && styles.rowPressed]}
                  >
                    <Text style={styles.pickerLabel}>Team</Text>
                    <View style={styles.pickerValueWrap}>
                      <Text style={styles.pickerValue} numberOfLines={1}>
                        {teamOptions.length === 0 ? 'No teams available' : selectedTeamLabel}
                      </Text>
                      <ChevronDown size={14} color={colors.textMuted} strokeWidth={1.75} />
                    </View>
                  </Pressable>

                  <View style={styles.divider} />

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setActivePicker('status')}
                    style={({ pressed }) => [styles.pickerRow, pressed && styles.rowPressed]}
                  >
                    <Text style={styles.pickerLabel}>Status</Text>
                    <View style={styles.pickerValueWrap}>
                      <Text style={styles.pickerValue} numberOfLines={1}>
                        {statusLabel(status)}
                      </Text>
                      <ChevronDown size={14} color={colors.textMuted} strokeWidth={1.75} />
                    </View>
                  </Pressable>
                </View>

                <View style={styles.formActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      resetCreateForm();
                      setShowCreate(false);
                    }}
                    style={({ pressed }) => [styles.secondaryButton, pressed && styles.rowPressed]}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={creating || !name.trim() || !teamId}
                    onPress={handleCreateProject}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      (creating || !name.trim() || !teamId) && styles.buttonDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {creating ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Create project</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {STATUS_FILTERS.map((opt) => {
              const selected = statusFilter === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setStatusFilter(opt.value)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    selected && styles.filterChipActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {error ? (
            <View style={styles.card}>
              <View style={styles.errorState}>
                <AlertCircle size={18} color={colors.danger} strokeWidth={1.75} />
                <Text style={styles.errorText}>{error}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => loadProjects()}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Retry</Text>
                </Pressable>
              </View>
            </View>
          ) : loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : filteredProjects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              sprite="planet"
              title={statusFilter === 'all' ? 'No projects yet' : 'No matching projects'}
              message={
                statusFilter === 'all'
                  ? 'Group related issues into projects to track delivery progress.'
                  : `No projects have status ${statusLabel(statusFilter).toLowerCase()}.`
              }
              actionLabel={statusFilter === 'all' ? 'New project' : 'Show all'}
              onAction={() => {
                if (statusFilter === 'all') {
                  setShowCreate(true);
                } else {
                  setStatusFilter('all');
                }
              }}
            />
          ) : (
            <View style={styles.list}>
              {filteredProjects.map((project) => {
                const projectId = idOf(project);
                const stats = project.stats || {};
                const totalIssues = Number(stats.totalIssues) || 0;
                const completedIssues = Number(stats.completedIssues) || 0;
                const progressPct = Math.max(
                  0,
                  Math.min(100, Number(stats.progressPercentage) || 0)
                );
                const dotColor = statusColor(project.status, colors);

                return (
                  <Pressable
                    key={String(projectId)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open project ${project.name}`}
                    onPress={() =>
                      router.push({
                        pathname: '/projects/[id]',
                        params: { id: String(projectId) },
                      })
                    }
                    style={({ pressed }) => [styles.projectCard, pressed && styles.rowPressed]}
                  >
                    <View style={styles.projectTopRow}>
                      <View style={styles.projectTitleWrap}>
                        <Text style={styles.projectName} numberOfLines={1}>
                          {project.name}
                        </Text>
                        {project.team?.key ? (
                          <View style={styles.keycap}>
                            <Text style={[styles.keycapText, numericText]}>
                              {project.team.key}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <ChevronRight size={16} color={colors.textMuted} strokeWidth={1.75} />
                    </View>

                    {project.description ? (
                      <Text style={styles.projectDescription} numberOfLines={2}>
                        {project.description}
                      </Text>
                    ) : null}

                    <View style={styles.projectMetaRow}>
                      <View style={styles.statusPill}>
                        <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
                        <Text style={styles.statusPillText}>{statusLabel(project.status)}</Text>
                      </View>
                      <Text style={[styles.statsText, numericText]}>
                        {completedIssues}/{totalIssues} done · {progressPct}%
                      </Text>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${progressPct}%`, backgroundColor: dotColor },
                        ]}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet
        visible={activePicker === 'team'}
        title="Team"
        options={teamOptions}
        value={teamId}
        onCommit={(next) => {
          setActivePicker(null);
          if (next) setTeamId(next);
        }}
        onClose={() => setActivePicker(null)}
      />

      <PickerSheet
        visible={activePicker === 'status'}
        title="Status"
        options={PROJECT_STATUS_OPTIONS}
        value={status}
        onCommit={(next) => {
          setActivePicker(null);
          if (next) setStatus(next);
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
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : radii.lg;

  return StyleSheet.create({
    flex: { flex: 1 },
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
      flex: 1,
      fontSize: isRetro ? 18 : isSky ? 18 : 15,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    iconButton: {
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
    headerActionButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: buttonRadius,
      backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
    },
    headerActionText: {
      fontSize: 13,
      fontWeight: isRetro ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    content: {
      padding: spacing.lg,
      gap: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    card: {
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    cardHeader: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    cardTitle: {
      fontSize: isRetro ? 16 : 14,
      fontWeight: fonts.heading ? '400' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    formBody: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    fieldGroup: {
      gap: spacing.xs,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    input: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: inputRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: fonts.body,
    },
    textArea: {
      minHeight: 80,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: inputRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
    },
    pickerGroup: {
      borderRadius: inputRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      overflow: 'hidden',
    },
    pickerRow: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      gap: spacing.md,
    },
    pickerLabel: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    pickerValueWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.xs,
    },
    pickerValue: {
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
    },
    formActions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    primaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
    },
    primaryButtonText: {
      fontSize: 14,
      fontWeight: isRetro ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    secondaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      borderWidth: isSky ? 0 : isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderRightWidth: isSky ? 0 : isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1,
      borderBottomWidth: isSky ? 0 : isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surfaceHover,
    },
    secondaryButtonText: {
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    pressed: {
      opacity: 0.85,
    },
    rowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.danger,
      backgroundColor: colors.background,
    },
    errorState: {
      padding: spacing.lg,
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.danger,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    filterChip: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      borderWidth: isSky ? 0 : isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: colors.surface,
    },
    filterChipActive: {
      backgroundColor: colors.surfaceActive,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.textSecondary,
    },
    filterChipText: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      color: colors.textPrimary,
    },
    loadingWrap: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    list: {
      gap: spacing.md,
    },
    projectCard: {
      padding: spacing.lg,
      gap: spacing.sm,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
    },
    projectTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    projectTitleWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    projectName: {
      flexShrink: 1,
      fontSize: isRetro ? 16 : 15,
      fontWeight: fonts.heading ? '400' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    keycap: {
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 2,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: colors.background,
    },
    keycapText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    projectDescription: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    projectMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: isSky ? 9999 : radii.sm,
      backgroundColor: colors.surfaceHover,
      borderWidth: isRetro ? 1 : 0,
      borderColor: colors.ink,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    statusPillText: {
      fontSize: 12,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    statsText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    progressTrack: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.surfaceActive,
      overflow: 'hidden',
      marginTop: spacing.xs,
    },
    progressFill: {
      height: '100%',
      borderRadius: 2,
    },
  });
}
