import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ArrowRightLeft, GitBranch } from 'lucide-react-native';
import {
  DEFAULT_COLUMNS,
  githubLinkView,
  idOf,
  resolveStatus,
  statusesForTeam,
} from '../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../lib/theme.js';
import { PickerSheet } from './PickerSheet.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';

function getIssueKey(issue, team) {
  if (issue?.identifier) return String(issue.identifier);
  if (issue?.key) return String(issue.key);
  const prefix = team?.key || issue?.teamKey || 'ISS';
  if (issue?.number !== undefined && issue?.number !== null) {
    return `${prefix}-${issue.number}`;
  }
  const rawId = idOf(issue);
  return rawId ? String(rawId).slice(0, 8) : 'ISSUE';
}

function getInitials(assignee) {
  if (!assignee || typeof assignee === 'string') return '';
  const source = assignee.name || assignee.displayName || assignee.email || '';
  const parts = String(source).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getGithubSummary(links) {
  if (!Array.isArray(links) || links.length === 0) return null;
  const views = links.map((link) => githubLinkView(link));
  const hasError = views.some((view) => !view.restricted && view.hasError);
  return {
    hasError,
    label: hasError
      ? views.length > 1
        ? `${views.length} GitHub links, sync error`
        : 'GitHub link, sync error'
      : views.length > 1
        ? `${views.length} GitHub links`
        : 'GitHub link',
  };
}

export function IssuesBoard({
  issues = [],
  teamMap,
  selectedTeam = null,
  onPressIssue,
  onMoveIssue,
  refreshing = false,
  onRefresh,
}) {
  const { colors, isSky, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isRetro, fonts),
    [colors, isSky, isRetro, fonts]
  );

  const [moveTarget, setMoveTarget] = useState(null);
  const [movingId, setMovingId] = useState(null);

  const columns = useMemo(() => {
    const base = selectedTeam ? statusesForTeam(selectedTeam) : DEFAULT_COLUMNS;
    return base.map((col) => ({
      name: col.name,
      color: col.color || colors.textMuted,
      category: col.category,
      items: [],
    }));
  }, [colors.textMuted, selectedTeam]);

  const groupedColumns = useMemo(() => {
    const next = columns.map((col) => ({ ...col, items: [] }));
    const byName = new Map();
    for (const col of next) {
      byName.set(String(col.name || '').trim().toLowerCase(), col);
    }

    for (const issue of issues) {
      const team =
        teamMap?.get?.(String(issue?.teamId ?? issue?.team?.id ?? '')) ||
        issue?.team ||
        selectedTeam ||
        null;
      const resolved = resolveStatus(issue, team);
      const key = String(resolved?.name || '').trim().toLowerCase();
      const targetCol = byName.get(key) || next[0];
      if (targetCol) {
        targetCol.items.push({ issue, team, resolvedStatus: resolved });
      }
    }
    return next;
  }, [columns, issues, selectedTeam, teamMap]);

  const moveOptions = useMemo(() => {
    if (!moveTarget) return [];
    const list = statusesForTeam(moveTarget.team || selectedTeam);
    return list.map((status) => ({
      value: status.name,
      label: status.name,
      color: status.color || colors.textMuted,
    }));
  }, [colors.textMuted, moveTarget, selectedTeam]);

  const handleCommitMove = useCallback(
    async (nextStatusName) => {
      const target = moveTarget;
      setMoveTarget(null);
      if (!target || !nextStatusName || typeof onMoveIssue !== 'function') return;

      const currentName = String(target.resolvedStatus?.name || target.issue?.status || '')
        .trim()
        .toLowerCase();
      if (currentName === String(nextStatusName).trim().toLowerCase()) return;

      const targetId = idOf(target.issue);
      setMovingId(targetId);
      try {
        await onMoveIssue(target.issue, nextStatusName);
      } finally {
        setMovingId((prev) => (prev === targetId ? null : prev));
      }
    },
    [moveTarget, onMoveIssue]
  );

  return (
    <View style={styles.root}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.boardContent}
      >
        {groupedColumns.map((column) => (
          <View key={column.name} style={styles.column}>
            <View style={styles.columnHeader}>
              <View style={styles.columnHeaderLeft}>
                <View style={[styles.statusDot, { backgroundColor: column.color }]} />
                <Text style={styles.columnTitle} numberOfLines={1}>
                  {column.name}
                </Text>
              </View>
              <View style={styles.columnCountBadge}>
                <Text style={[styles.columnCountText, numericText]}>
                  {column.items.length}
                </Text>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.columnList}
              refreshControl={
                onRefresh ? (
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    tintColor={colors.accent}
                    colors={[colors.accent]}
                  />
                ) : undefined
              }
            >
              {column.items.length === 0 ? (
                <View style={styles.emptyColumn}>
                  <Text style={styles.emptyColumnText}>No issues</Text>
                </View>
              ) : (
                column.items.map(({ issue, team, resolvedStatus }) => {
                  const issueId = idOf(issue);
                  const issueKey = getIssueKey(issue, team);
                  const title = issue?.title || 'Untitled issue';
                  const initials = getInitials(issue?.assignee);
                  const github = getGithubSummary(issue?.links);
                  const isMoving = Boolean(issueId && movingId === issueId);

                  return (
                    <Pressable
                      key={String(issueId || issueKey)}
                      onPress={() => onPressIssue?.(issue)}
                      accessibilityRole="button"
                      accessibilityLabel={`${issueKey}, ${title}, ${resolvedStatus?.name || column.name}`}
                      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                    >
                      <View style={styles.cardTop}>
                        <View style={styles.keycap}>
                          <Text style={[styles.keyText, numericText]}>{issueKey}</Text>
                        </View>

                        {onMoveIssue ? (
                          <Pressable
                            onPress={(e) => {
                              e?.stopPropagation?.();
                              setMoveTarget({ issue, team, resolvedStatus });
                            }}
                            disabled={isMoving}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${issueKey} to another status`}
                            style={({ pressed }) => [
                              styles.moveButton,
                              pressed && styles.moveButtonPressed,
                            ]}
                          >
                            {isMoving ? (
                              <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                              <ArrowRightLeft
                                size={14}
                                color={colors.textSecondary}
                                strokeWidth={1.75}
                              />
                            )}
                          </Pressable>
                        ) : null}
                      </View>

                      <Text style={styles.cardTitle} numberOfLines={3}>
                        {title}
                      </Text>

                      <View style={styles.cardMeta}>
                        <PriorityBadge priority={issue?.priority} />

                        <View style={styles.cardMetaRight}>
                          {github ? (
                            <View
                              style={styles.githubIndicator}
                              accessible
                              accessibilityRole="text"
                              accessibilityLabel={github.label}
                            >
                              <GitBranch
                                size={14}
                                color={colors.textMuted}
                                strokeWidth={1.75}
                              />
                              <View
                                style={[
                                  styles.githubDot,
                                  github.hasError && styles.githubDotError,
                                ]}
                              />
                            </View>
                          ) : null}

                          {initials ? (
                            <View style={styles.avatar}>
                              <Text style={[styles.avatarText, numericText]}>
                                {initials}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        ))}
      </ScrollView>

      <PickerSheet
        visible={Boolean(moveTarget)}
        title="Move status"
        options={moveOptions}
        value={moveTarget?.resolvedStatus?.name || moveTarget?.issue?.status || null}
        onCommit={handleCommitMove}
        onClose={() => setMoveTarget(null)}
      />
    </View>
  );
}

const createStyles = (colors, isSky, isRetro, fonts) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    boardContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: 96,
      gap: spacing.md,
      alignItems: 'flex-start',
    },
    column: {
      width: 280,
      maxHeight: '100%',
      borderRadius: isRetro ? 4 : isSky ? 24 : radii.xl,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    columnHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderBottomWidth: isSky ? 0 : isRetro ? 2 : 1,
      borderBottomColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isRetro
        ? colors.surfaceActive
        : isSky
          ? colors.surface
          : colors.surface,
      gap: spacing.sm,
    },
    columnHeaderLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    columnTitle: {
      flexShrink: 1,
      fontSize: isRetro ? 15 : 13,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.textPrimary,
    },
    columnCountBadge: {
      minWidth: 24,
      paddingHorizontal: spacing.xs,
      paddingVertical: 2,
      borderRadius: isSky ? 9999 : radii.sm,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
      backgroundColor: isSky
        ? colors.tints?.inner || colors.background
        : colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    columnCountText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    columnList: {
      padding: spacing.sm,
      gap: spacing.sm,
      paddingBottom: spacing.lg,
    },
    emptyColumn: {
      minHeight: 72,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.md,
      borderRadius: isSky ? 16 : radii.md,
      borderWidth: isSky ? 0 : 1,
      borderStyle: 'dashed',
      borderColor: colors.border,
    },
    emptyColumnText: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    card: {
      padding: spacing.md,
      gap: spacing.sm,
      borderRadius: isRetro ? 4 : isSky ? 18 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 3 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 3 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isSky
        ? colors.tints?.inner || colors.background
        : colors.background,
    },
    cardPressed: {
      backgroundColor: colors.surfaceHover,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    keycap: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: isRetro ? 2 : isSky ? 9999 : radii.sm,
      borderWidth: isSky ? 0 : isRetro ? 1.5 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isRetro
        ? colors.surfaceActive
        : isSky
          ? colors.tints?.sky || colors.surface
          : colors.surface,
    },
    keyText: {
      fontSize: 11,
      lineHeight: 16,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    moveButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      marginVertical: -spacing.xs,
      marginRight: -spacing.xs,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moveButtonPressed: {
      backgroundColor: colors.surfaceHover,
    },
    cardTitle: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    cardMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    cardMetaRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    githubIndicator: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    githubDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.success,
    },
    githubDotError: {
      backgroundColor: colors.danger,
    },
    avatar: {
      width: 24,
      height: 24,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500',
      color: colors.textPrimary,
    },
  });

export default IssuesBoard;
