import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Trash2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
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

export default function ProjectDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const projectId = Array.isArray(params.id) ? params.id[0] : params.id;

  const { apiClient } = useAuth();
  const { retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [project, setProject] = useState(null);
  const [issues, setIssues] = useState([]);
  const [issuesError, setIssuesError] = useState(null);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Edit form state
  const [nameInput, setNameInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [statusInput, setStatusInput] = useState('planned');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);

  const mountedRef = useRef(true);
  const loadGenRef = useRef(0);
  const issuesLoadGenRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadGenRef.current += 1;
      issuesLoadGenRef.current += 1;
    };
  }, []);

  const hydrateForm = useCallback((proj) => {
    setNameInput(proj?.name ?? '');
    setDescriptionInput(proj?.description ?? '');
    setStatusInput(proj?.status ?? 'planned');
  }, []);

  const fetchAllProjectIssues = useCallback(
    async (pid) => {
      const limit = 100;
      const maxPages = 20;
      const all = [];
      for (let page = 1; page <= maxPages; page += 1) {
        const res = await apiClient.get(
          `/projects/${encodeURIComponent(pid)}/issues?page=${page}&limit=${limit}`
        );
        const batch = Array.isArray(res)
          ? res
          : Array.isArray(res?.issues)
            ? res.issues
            : null;
        if (!batch) break;
        all.push(...batch);
        const totalPages = Number(res?.pagination?.totalPages);
        if (Number.isFinite(totalPages) && totalPages > 0 && page >= totalPages) break;
        if (res?.pagination?.hasMore === false) break;
        if (batch.length < limit) break;
      }
      return all;
    },
    [apiClient]
  );

  const loadIssues = useCallback(async () => {
    if (!projectId) return;
    const gen = (issuesLoadGenRef.current += 1);
    setIssuesLoading(true);
    setIssuesError(null);
    try {
      const allIssues = await fetchAllProjectIssues(projectId);
      if (!mountedRef.current || gen !== issuesLoadGenRef.current) return;
      setIssues(allIssues);
    } catch (err) {
      if (!mountedRef.current || gen !== issuesLoadGenRef.current) return;
      setIssuesError(err?.message || 'Unable to load project issues.');
    } finally {
      if (mountedRef.current && gen === issuesLoadGenRef.current) {
        setIssuesLoading(false);
      }
    }
  }, [fetchAllProjectIssues, projectId]);

  const loadProject = useCallback(
    async ({ silent = false } = {}) => {
      if (!projectId) {
        setError('Missing project ID.');
        setLoading(false);
        return;
      }
      const gen = (loadGenRef.current += 1);
      const issuesGen = (issuesLoadGenRef.current += 1);
      if (!silent) setLoading(true);
      setError(null);
      setIssuesError(null);
      setIssuesLoading(true);
      try {
        const [projResult, issuesResult] = await Promise.allSettled([
          apiClient.get(`/projects/${encodeURIComponent(projectId)}`),
          fetchAllProjectIssues(projectId),
        ]);
        if (!mountedRef.current || gen !== loadGenRef.current) return;
        if (projResult.status === 'rejected') {
          throw projResult.reason;
        }
        const fetched = projResult.value?.project ?? projResult.value;
        setProject(fetched);
        hydrateForm(fetched);

        if (gen === loadGenRef.current && issuesGen === issuesLoadGenRef.current) {
          if (issuesResult.status === 'fulfilled') {
            setIssues(issuesResult.value);
            setIssuesError(null);
          } else {
            setIssues([]);
            setIssuesError(
              issuesResult.reason?.message || 'Unable to load project issues.'
            );
          }
        }
      } catch (err) {
        if (!mountedRef.current || gen !== loadGenRef.current) return;
        setError(err?.message || 'Unable to load project.');
      } finally {
        if (mountedRef.current && issuesGen === issuesLoadGenRef.current) {
          setIssuesLoading(false);
        }
        if (mountedRef.current && gen === loadGenRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiClient, fetchAllProjectIssues, hydrateForm, projectId]
  );

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadProject({ silent: true });
  }, [loadProject]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/projects');
    }
  }, [router]);

  const hasChanges = Boolean(
    project &&
      (nameInput.trim() !== (project.name ?? '') ||
        descriptionInput !== (project.description ?? '') ||
        statusInput !== (project.status ?? 'planned'))
  );

  const handleSave = useCallback(async () => {
    if (!project || saving || !hasChanges) return;
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setSaveError('Project name is required.');
      setSaved(false);
      return;
    }

    const updates = {};
    if (trimmedName !== (project.name ?? '')) updates.name = trimmedName;
    if (descriptionInput !== (project.description ?? '')) updates.description = descriptionInput.trim();
    if (statusInput !== (project.status ?? 'planned')) updates.status = statusInput;

    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const res = await apiClient.patch(`/projects/${encodeURIComponent(projectId)}`, updates);
      if (!mountedRef.current) return;
      const updated = res?.project ?? res;
      if (updated) {
        setProject(updated);
        hydrateForm(updated);
      }
      if (typeof retry === 'function') retry('projects');
      setSaved(true);
    } catch (err) {
      if (!mountedRef.current) return;
      setSaveError(err?.message || 'Unable to update project.');
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }, [
    apiClient,
    descriptionInput,
    hasChanges,
    hydrateForm,
    nameInput,
    project,
    projectId,
    retry,
    saving,
    statusInput,
  ]);

  const performDelete = useCallback(async () => {
    if (deleting || !projectId) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await apiClient.delete(`/projects/${encodeURIComponent(projectId)}`);
      if (typeof retry === 'function') retry('projects');
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/projects');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setSaveError(err?.message || 'Unable to delete project.');
      setDeleting(false);
    }
  }, [apiClient, deleting, projectId, retry, router]);

  const handleDeletePress = useCallback(() => {
    Alert.alert(
      'Delete project',
      'Delete this project permanently? Issues in this project will remain in the team.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: performDelete },
      ]
    );
  }, [performDelete]);

  const stats = project?.stats || {};
  const totalIssues = Number(stats.totalIssues) || 0;
  const completedIssues = Number(stats.completedIssues) || 0;
  const progressPct = Math.max(0, Math.min(100, Number(stats.progressPercentage) || 0));
  const dotColor = statusColor(project?.status, colors);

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
          {project?.name || 'Project'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete project"
          disabled={!project || deleting}
          onPress={handleDeletePress}
          style={({ pressed }) => [
            styles.iconButton,
            (!project || deleting) && styles.buttonDisabled,
            pressed && styles.pressed,
          ]}
        >
          {deleting ? (
            <ActivityIndicator size="small" color={colors.danger} />
          ) : (
            <Trash2 size={16} color={colors.danger} strokeWidth={1.75} />
          )}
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
          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : error ? (
            <View style={styles.card}>
              <View style={styles.errorState}>
                <AlertCircle size={18} color={colors.danger} strokeWidth={1.75} />
                <Text style={styles.errorText}>{error}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => loadProject()}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Retry</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              {/* Progress telemetry */}
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Progress</Text>
                  {project?.team?.key ? (
                    <View style={styles.keycap}>
                      <Text style={[styles.keycapText, numericText]}>{project.team.key}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.progressBody}>
                  <View style={styles.progressSummaryRow}>
                    <Text style={[styles.progressPctText, numericText]}>{progressPct}%</Text>
                    <Text style={[styles.mutedText, numericText]}>
                      {completedIssues}/{totalIssues} issues done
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

                  <View style={styles.statsGrid}>
                    <StatChip label="Backlog" value={stats.backlogIssues ?? 0} styles={styles} />
                    <StatChip label="Todo" value={stats.unstartedIssues ?? 0} styles={styles} />
                    <StatChip label="In progress" value={stats.startedIssues ?? 0} styles={styles} />
                    <StatChip label="Done" value={stats.completedIssues ?? 0} styles={styles} />
                  </View>
                </View>
              </View>

              {/* Edit details */}
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Project details</Text>
                </View>

                <View style={styles.formBody}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Name</Text>
                    <TextInput
                      value={nameInput}
                      onChangeText={(text) => {
                        setNameInput(text);
                        setSaved(false);
                        if (saveError) setSaveError(null);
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
                      value={descriptionInput}
                      onChangeText={(text) => {
                        setDescriptionInput(text);
                        setSaved(false);
                        if (saveError) setSaveError(null);
                      }}
                      placeholder="Scope and goals"
                      placeholderTextColor={colors.textMuted}
                      maxLength={2000}
                      multiline
                      textAlignVertical="top"
                      accessibilityLabel="Project description"
                      style={styles.textArea}
                    />
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setStatusPickerOpen(true)}
                    style={({ pressed }) => [styles.pickerRow, pressed && styles.rowPressed]}
                  >
                    <Text style={styles.fieldLabel}>Status</Text>
                    <View style={styles.pickerValueWrap}>
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: statusColor(statusInput, colors) },
                        ]}
                      />
                      <Text style={styles.pickerValue}>{statusLabel(statusInput)}</Text>
                      <ChevronDown size={14} color={colors.textMuted} strokeWidth={1.75} />
                    </View>
                  </Pressable>

                  <View style={styles.formFooter}>
                    <View style={styles.statusMessage}>
                      {saveError ? (
                        <Text style={styles.errorText}>{saveError}</Text>
                      ) : saved ? (
                        <Text style={styles.successText}>Changes saved.</Text>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      disabled={saving || !hasChanges}
                      onPress={handleSave}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        (saving || !hasChanges) && styles.buttonDisabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      {saving ? (
                        <ActivityIndicator size="small" color={colors.onAccent} />
                      ) : (
                        <Text style={styles.primaryButtonText}>Save changes</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Linked issues */}
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Issues</Text>
                  <Text style={[styles.mutedText, numericText]}>{totalIssues}</Text>
                </View>

                <View style={styles.card}>
                  {issuesLoading && issues.length === 0 ? (
                    <View style={styles.emptyInline}>
                      <ActivityIndicator size="small" color={colors.accent} />
                    </View>
                  ) : issuesError ? (
                    <View style={styles.errorState}>
                      <AlertCircle size={18} color={colors.danger} strokeWidth={1.75} />
                      <Text style={styles.errorText}>{issuesError}</Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={loadIssues}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>Retry</Text>
                      </Pressable>
                    </View>
                  ) : issues.length === 0 ? (
                    <View style={styles.emptyInline}>
                      <Text style={styles.mutedText}>No issues assigned to this project.</Text>
                    </View>
                  ) : (
                    issues.map((issue, index) => {
                      const issueId = idOf(issue);
                      const isLast = index === issues.length - 1;
                      return (
                        <Pressable
                          key={String(issueId)}
                          accessibilityRole="button"
                          onPress={() =>
                            router.push({
                              pathname: '/issues/[id]',
                              params: { id: String(issueId) },
                            })
                          }
                          style={({ pressed }) => [
                            styles.issueRow,
                            !isLast && styles.rowDivider,
                            pressed && styles.rowPressed,
                          ]}
                        >
                          <View style={styles.issueTextWrap}>
                            {issue.identifier ? (
                              <Text style={[styles.issueIdentifier, numericText]}>
                                {issue.identifier}
                              </Text>
                            ) : null}
                            <Text style={styles.issueTitle} numberOfLines={1}>
                              {issue.title}
                            </Text>
                          </View>
                          <ChevronRight size={14} color={colors.textMuted} strokeWidth={1.75} />
                        </Pressable>
                      );
                    })
                  )}
                </View>
              </View>

              {/* Danger zone */}
              <View style={styles.card}>
                <Pressable
                  accessibilityRole="button"
                  disabled={deleting}
                  onPress={handleDeletePress}
                  style={({ pressed }) => [
                    styles.dangerRow,
                    deleting && styles.buttonDisabled,
                    pressed && styles.rowPressed,
                  ]}
                >
                  {deleting ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <Trash2 size={16} color={colors.danger} strokeWidth={1.75} />
                  )}
                  <Text style={styles.dangerText}>Delete project</Text>
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet
        visible={statusPickerOpen}
        title="Status"
        options={PROJECT_STATUS_OPTIONS}
        value={statusInput}
        onCommit={(next) => {
          setStatusPickerOpen(false);
          if (next) {
            setStatusInput(next);
            setSaved(false);
            if (saveError) setSaveError(null);
          }
        }}
        onClose={() => setStatusPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

function StatChip({ label, value, styles }) {
  return (
    <View style={styles.statChip}>
      <Text style={[styles.statChipValue, numericText]}>{Number(value) || 0}</Text>
      <Text style={styles.statChipLabel}>{label}</Text>
    </View>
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
    content: {
      padding: spacing.lg,
      gap: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    loadingWrap: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    section: {
      gap: spacing.sm,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      fontSize: isRetro ? 16 : isSky ? 14 : 13,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: isRetro ? colors.accent : isSky ? colors.textPrimary : colors.textSecondary,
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
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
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
    progressBody: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    progressSummaryRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
    },
    progressPctText: {
      fontSize: 24,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    progressTrack: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceActive,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 3,
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    statChip: {
      flexGrow: 1,
      minWidth: 72,
      padding: spacing.sm,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : radii.md,
      borderWidth: isSky ? 0 : isRetro || isComic ? 1.5 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      gap: 2,
    },
    statChipValue: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    statChipLabel: {
      fontSize: 11,
      fontFamily: fonts.body,
      color: colors.textMuted,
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
      minHeight: 88,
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
    pickerRow: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      borderRadius: inputRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    pickerValueWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    pickerValue: {
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    formFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    statusMessage: {
      flex: 1,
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
    errorState: {
      padding: spacing.lg,
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    errorText: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.danger,
    },
    successText: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.success,
    },
    mutedText: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    emptyInline: {
      padding: spacing.lg,
    },
    issueRow: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.sm,
    },
    issueTextWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    issueIdentifier: {
      fontSize: 12,
      color: colors.textMuted,
    },
    issueTitle: {
      flex: 1,
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    dangerRow: {
      minHeight: minTouchTarget + 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    dangerText: {
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.danger,
    },
  });
}
