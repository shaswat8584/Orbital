import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  GitBranch,
  Globe,
  RefreshCw,
  Shield,
  Unlink,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { idOf } from '../../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../../lib/theme.js';

const SYNC_MODE_LABELS = {
  two_way: 'Two-way sync',
  inbound: 'Inbound only',
  off: 'Off',
};

const PUBLISH_PERMISSION_LABELS = {
  admins: 'Admins only',
  all_members: 'All members',
};

const PUBLISH_DEFAULT_LABELS = {
  opt_in: 'Opt in per issue',
  opt_out: 'Enabled by default',
};

const DELETE_BEHAVIOR_LABELS = {
  unlink: 'Unlink only',
  close_not_planned: 'Close as not planned',
};

function formatDateShort(value) {
  if (!value) return 'Unknown';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function GithubIntegrationScreen() {
  const router = useRouter();
  const { apiClient, user } = useAuth();
  const { workspace, workspaceId, teams } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const isAdmin = workspace?.role === 'owner' || workspace?.role === 'admin';

  const [integration, setIntegration] = useState(null);
  const [integrations, setIntegrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [syncingRepo, setSyncingRepo] = useState(null);
  const [syncResults, setSyncResults] = useState({});
  const [syncErrors, setSyncErrors] = useState({});
  const [disconnectingId, setDisconnectingId] = useState(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const teamNameById = useMemo(() => {
    const map = {};
    for (const team of teams || []) {
      const id = idOf(team);
      if (id) map[String(id)] = team.name || team.key || 'Team';
    }
    return map;
  }, [teams]);

  const loadConfig = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!workspaceId) {
        setIntegration(null);
        setIntegrations([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await apiClient.get(
          `/workspaces/${encodeURIComponent(workspaceId)}/integrations/github`
        );
        if (!mountedRef.current) return;
        const primary = res?.integration ?? null;
        const list = Array.isArray(res?.integrations)
          ? res.integrations
          : primary && primary.installationId
            ? [primary]
            : [];
        setIntegration(primary);
        setIntegrations(list);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to load GitHub integration status.');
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
    loadConfig();
  }, [loadConfig]);

  const repoEntries = useMemo(() => {
    const mappings = integration?.repoMappings;
    if (!mappings || typeof mappings !== 'object') return [];
    return Object.entries(mappings).sort(([a], [b]) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );
  }, [integration?.repoMappings]);

  const handleManualSync = useCallback(
    async (repoFullName, mapping) => {
      if (!workspaceId || !isAdmin || syncingRepo) return;

      setSyncingRepo(repoFullName);
      setSyncErrors((prev) => {
        const next = { ...prev };
        delete next[repoFullName];
        return next;
      });
      setSyncResults((prev) => {
        const next = { ...prev };
        delete next[repoFullName];
        return next;
      });

      try {
        const payload = { repoFullName };
        if (mapping?.teamId) payload.teamId = mapping.teamId;
        const result = await apiClient.post(
          `/workspaces/${encodeURIComponent(workspaceId)}/integrations/github/import`,
          payload
        );
        if (!mountedRef.current) return;
        setSyncResults((prev) => ({
          ...prev,
          [repoFullName]: result,
        }));
      } catch (err) {
        if (!mountedRef.current) return;
        setSyncErrors((prev) => ({
          ...prev,
          [repoFullName]: err?.message || 'Unable to sync issues for this repository.',
        }));
      } finally {
        if (mountedRef.current) {
          setSyncingRepo(null);
        }
      }
    },
    [apiClient, isAdmin, syncingRepo, workspaceId]
  );

  const performDisconnect = useCallback(
    async (installationId) => {
      if (!workspaceId || !isAdmin || disconnectingId) return;
      setDisconnectingId(installationId || 'all');
      setError(null);

      try {
        const query = installationId
          ? `?installationId=${encodeURIComponent(installationId)}`
          : '';
        await apiClient.delete(
          `/workspaces/${encodeURIComponent(workspaceId)}/integrations/github${query}`
        );
        if (!mountedRef.current) return;
        await loadConfig({ isRefresh: true });
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to disconnect GitHub installation.');
      } finally {
        if (mountedRef.current) {
          setDisconnectingId(null);
        }
      }
    },
    [apiClient, disconnectingId, isAdmin, loadConfig, workspaceId]
  );

  const confirmDisconnect = useCallback(
    (inst) => {
      const label = inst?.accountLogin ? `@${inst.accountLogin}` : 'this GitHub installation';
      Alert.alert(
        'Disconnect GitHub',
        `Remove ${label} from ${workspace?.name || 'this workspace'}. Existing issue links will remain intact.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Disconnect',
            style: 'destructive',
            onPress: () => performDisconnect(inst?.installationId),
          },
        ]
      );
    },
    [performDisconnect, workspace?.name]
  );

  const hasConnection = integrations.length > 0 || repoEntries.length > 0;
  const settings = integration?.settings || {};

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <RetroDots maskTop />
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <ArrowLeft color={colors.textPrimary} size={18} strokeWidth={1.75} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>GitHub integration</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Refresh GitHub status"
          onPress={() => loadConfig({ isRefresh: true })}
          disabled={loading || refreshing}
          style={styles.headerAction}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <RefreshCw color={colors.textPrimary} size={16} strokeWidth={1.75} />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadConfig({ isRefresh: true })}
            tintColor={colors.accent}
          />
        }
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.mutedText}>Loading GitHub status</Text>
          </View>
        ) : (
          <>
            {error ? (
              <View style={styles.bannerCard}>
                <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                <View style={styles.bannerContent}>
                  <Text style={styles.errorText}>{error}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => loadConfig()}
                    style={styles.secondaryButtonSmall}
                  >
                    <Text style={styles.secondaryButtonText}>Retry</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* Personal account link */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Linked account</Text>
              <View style={styles.card}>
                <View style={styles.infoRow}>
                  <GitBranch size={16} color={colors.textMuted} strokeWidth={1.75} />
                  <Text style={styles.infoLabel}>GitHub profile</Text>
                  <Text style={[styles.infoValue, numericText]}>
                    {user?.githubUsername ? `@${user.githubUsername}` : 'Not linked'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Workspace connection status */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>App installations</Text>
              <View style={styles.card}>
                {integrations.length === 0 ? (
                  <View style={styles.cardPadding}>
                    <View style={styles.statusHeader}>
                      <View
                        style={[styles.statusDot, { backgroundColor: colors.textMuted }]}
                      />
                      <Text style={styles.statusTitle}>
                        {hasConnection ? 'Shared mappings active' : 'Not connected'}
                      </Text>
                    </View>
                    <Text style={styles.mutedText}>
                      {isAdmin
                        ? 'No GitHub App installation is linked to your account in this workspace.'
                        : 'Workspace admins manage GitHub App installations and repository sync.'}
                    </Text>
                  </View>
                ) : (
                  integrations.map((inst, index) => {
                    const isLast = index === integrations.length - 1;
                    const needsReconnect = Boolean(inst.needsReconnect);
                    const isBusy = disconnectingId === inst.installationId;

                    return (
                      <View
                        key={String(inst.installationId || inst.id || index)}
                        style={[styles.cardPadding, !isLast && styles.rowDivider]}
                      >
                        <View style={styles.installationTopRow}>
                          <View style={styles.statusHeader}>
                            <View
                              style={[
                                styles.statusDot,
                                {
                                  backgroundColor: needsReconnect
                                    ? colors.warning
                                    : colors.success,
                                },
                              ]}
                            />
                            <Text style={styles.installationName}>
                              {inst.accountLogin ? `@${inst.accountLogin}` : 'GitHub App'}
                            </Text>
                          </View>
                          <Text style={[styles.badgeText, numericText]}>
                            {needsReconnect ? 'Reconnect needed' : 'Connected'}
                          </Text>
                        </View>

                        <View style={styles.metaGrid}>
                          <View style={styles.metaItem}>
                            <Text style={styles.metaLabel}>Installation</Text>
                            <Text style={[styles.metaValue, numericText]}>
                              {inst.installationId || 'Unknown'}
                            </Text>
                          </View>
                          <View style={styles.metaItem}>
                            <Text style={styles.metaLabel}>Verified</Text>
                            <Text style={[styles.metaValue, numericText]}>
                              {formatDateShort(inst.ownerVerifiedAt || inst.updatedAt)}
                            </Text>
                          </View>
                        </View>

                        {isAdmin ? (
                          <View style={styles.actionRow}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Disconnect ${inst.accountLogin || 'GitHub installation'}`}
                              onPress={() => confirmDisconnect(inst)}
                              disabled={Boolean(disconnectingId)}
                              style={({ pressed }) => [
                                styles.dangerButton,
                                Boolean(disconnectingId) && styles.buttonDisabled,
                                pressed && styles.rowPressed,
                              ]}
                            >
                              {isBusy ? (
                                <ActivityIndicator size="small" color={colors.danger} />
                              ) : (
                                <>
                                  <Unlink size={14} color={colors.danger} strokeWidth={1.75} />
                                  <Text style={styles.dangerButtonText}>Disconnect</Text>
                                </>
                              )}
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            {/* Web installation note */}
            <View style={styles.noteCard}>
              <Globe size={16} color={colors.textSecondary} strokeWidth={1.75} />
              <Text style={styles.noteText}>
                Full GitHub App installation, OAuth account verification, and new repository
                mapping require opening Orbital on the web.
              </Text>
            </View>

            {/* Repository mappings */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Repository mappings</Text>
                <Text style={[styles.countText, numericText]}>{repoEntries.length}</Text>
              </View>
              <View style={styles.card}>
                {repoEntries.length === 0 ? (
                  <View style={styles.cardPadding}>
                    <Text style={styles.mutedText}>No repositories are mapped yet.</Text>
                  </View>
                ) : (
                  repoEntries.map(([repoFullName, mapping], index) => {
                    const isLast = index === repoEntries.length - 1;
                    const teamName =
                      (mapping?.teamId && teamNameById[String(mapping.teamId)]) ||
                      'Default team';
                    const syncModeLabel =
                      SYNC_MODE_LABELS[mapping?.syncMode] || mapping?.syncMode || 'Two-way sync';
                    const isSyncing = syncingRepo === repoFullName;
                    const syncResult = syncResults[repoFullName];
                    const syncError = syncErrors[repoFullName];

                    return (
                      <View
                        key={repoFullName}
                        style={[styles.cardPadding, !isLast && styles.rowDivider]}
                      >
                        <View style={styles.repoTopRow}>
                          <Text style={[styles.repoName, numericText]} numberOfLines={1}>
                            {repoFullName}
                          </Text>
                        </View>

                        <View style={styles.metaGrid}>
                          <View style={styles.metaItem}>
                            <Text style={styles.metaLabel}>Team</Text>
                            <Text style={styles.metaValue}>{teamName}</Text>
                          </View>
                          <View style={styles.metaItem}>
                            <Text style={styles.metaLabel}>Sync mode</Text>
                            <Text style={styles.metaValue}>{syncModeLabel}</Text>
                          </View>
                          <View style={styles.metaItem}>
                            <Text style={styles.metaLabel}>Status labels</Text>
                            <Text style={styles.metaValue}>
                              {mapping?.statusLabels === false ? 'Disabled' : 'Enabled'}
                            </Text>
                          </View>
                        </View>

                        {syncResult ? (
                          <View style={styles.inlineFeedback}>
                            <CheckCircle2
                              size={14}
                              color={colors.success}
                              strokeWidth={1.75}
                            />
                            <Text style={styles.successText}>
                              <Text style={numericText}>{syncResult.imported ?? 0}</Text>
                              {' imported, '}
                              <Text style={numericText}>{syncResult.skipped ?? 0}</Text>
                              {' skipped'}
                            </Text>
                          </View>
                        ) : null}

                        {syncError ? (
                          <Text style={styles.errorText}>{syncError}</Text>
                        ) : null}

                        {isAdmin ? (
                          <View style={styles.actionRow}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Sync issues from ${repoFullName}`}
                              onPress={() => handleManualSync(repoFullName, mapping)}
                              disabled={Boolean(syncingRepo)}
                              style={({ pressed }) => [
                                styles.primaryButtonSmall,
                                Boolean(syncingRepo) && styles.buttonDisabled,
                                pressed && styles.buttonPressed,
                              ]}
                            >
                              {isSyncing ? (
                                <ActivityIndicator size="small" color={colors.onAccent} />
                              ) : (
                                <>
                                  <RefreshCw
                                    size={14}
                                    color={colors.onAccent}
                                    strokeWidth={1.75}
                                  />
                                  <Text style={styles.primaryButtonSmallText}>Sync issues</Text>
                                </>
                              )}
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            {/* Sync policies */}
            {integrations.length > 0 || settings.publishPermission || settings.publishDefault ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Policies</Text>
                <View style={styles.card}>
                  <View style={[styles.infoRow, styles.rowDivider]}>
                    <Shield size={16} color={colors.textMuted} strokeWidth={1.75} />
                    <Text style={styles.infoLabel}>Publish permission</Text>
                    <Text style={styles.infoValue}>
                      {PUBLISH_PERMISSION_LABELS[settings.publishPermission] ||
                        'Admins only'}
                    </Text>
                  </View>
                  <View style={[styles.infoRow, styles.rowDivider]}>
                    <Text style={styles.infoLabelIndented}>Default behavior</Text>
                    <Text style={styles.infoValue}>
                      {PUBLISH_DEFAULT_LABELS[settings.publishDefault] ||
                        'Opt in per issue'}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabelIndented}>On issue delete</Text>
                    <Text style={styles.infoValue}>
                      {DELETE_BEHAVIOR_LABELS[settings.deleteBehavior] || 'Unlink only'}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const useAccentFill = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const accentBg = useAccentFill ? colors.accentFill : colors.accent;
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
  const outlineBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1;
  const outlineBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1;
  const outlineBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1;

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
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      minHeight: 52,
      backgroundColor: isRetro
        ? colors.headerBg
        : isSky
          ? colors.background
          : colors.surface,
      borderBottomWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
    },
    backButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerAction: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: isRetro ? 18 : 16,
      fontWeight: fonts.heading ? '400' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    content: {
      padding: spacing.lg,
      gap: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    centerBox: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      gap: spacing.sm,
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
      letterSpacing: isSky ? -0.2 : 0,
      color: isRetro ? colors.accent : isSky ? colors.textPrimary : colors.textSecondary,
    },
    countText: {
      fontSize: 12,
      color: colors.textMuted,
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
    cardPadding: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    rowPressed: {
      opacity: 0.8,
    },
    bannerCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
    },
    bannerContent: {
      flex: 1,
      gap: spacing.sm,
      alignItems: 'flex-start',
    },
    noteCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
    },
    noteText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    infoRow: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.md,
    },
    infoLabel: {
      flex: 1,
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    infoLabelIndented: {
      flex: 1,
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
      paddingLeft: 28,
    },
    infoValue: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    statusHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    statusTitle: {
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    installationTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    installationName: {
      fontSize: 15,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    badgeText: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    repoTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    repoName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    metaGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.lg,
    },
    metaItem: {
      gap: spacing.xs,
      minWidth: 96,
    },
    metaLabel: {
      fontSize: 12,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    metaValue: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    inlineFeedback: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    primaryButtonSmall: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
      borderRadius: buttonRadius,
      backgroundColor: accentBg,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
    },
    primaryButtonSmallText: {
      fontSize: 14,
      fontWeight: fonts.heading || fonts.semibold ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    secondaryButtonSmall: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: buttonRadius,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surfaceHover,
    },
    secondaryButtonText: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    dangerButton: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      borderRadius: buttonRadius,
      borderWidth: outlineBorderWidth,
      borderRightWidth: outlineBorderRightWidth,
      borderBottomWidth: outlineBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    dangerButtonText: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.danger,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    buttonPressed: {
      opacity: 0.85,
    },
    mutedText: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textMuted,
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
  });
}
