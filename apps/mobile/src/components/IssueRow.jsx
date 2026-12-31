import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GitBranch } from 'lucide-react-native';
import { githubLinkView, idOf, resolveStatus } from '../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../lib/theme.js';
import { PriorityBadge } from './PriorityBadge.jsx';
import { StatusPill } from './StatusPill.jsx';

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
  const restricted = views.some((view) => view.restricted);
  const hasError = views.some((view) => !view.restricted && view.hasError);

  if (restricted) {
    return {
      restricted: true,
      hasError: false,
      label:
        views.length > 1
          ? `${views.length} GitHub links (restricted)`
          : 'GitHub link (restricted)',
    };
  }

  return {
    restricted: false,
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

export function IssueRow({ issue, team, onPress }) {
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );
  const status = resolveStatus(issue, team);
  const issueKey = getIssueKey(issue, team);
  const title = issue?.title || 'Untitled issue';
  const initials = getInitials(issue?.assignee);
  const assigneeName =
    issue?.assignee && typeof issue.assignee === 'object'
      ? issue.assignee.name || issue.assignee.displayName || issue.assignee.email
      : null;
  const github = getGithubSummary(issue?.links);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${issueKey}, ${title}, ${status.name}`}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.rowPressed]}
    >
      <View style={styles.topLine}>
        <View style={styles.keycap}>
          <Text style={[styles.keyText, numericText]}>{issueKey}</Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
      </View>

      <View style={styles.metaLine}>
        <View style={styles.metaLeft}>
          <StatusPill status={status} />
          <PriorityBadge priority={issue?.priority} />
        </View>

        <View style={styles.metaRight}>
          {github ? (
            <View
              style={styles.githubIndicator}
              accessible
              accessibilityRole="text"
              accessibilityLabel={github.label}
            >
              <GitBranch size={14} color={colors.textMuted} strokeWidth={1.75} />
              <View
                style={[
                  styles.githubDot,
                  github.hasError && styles.githubDotError,
                ]}
              />
            </View>
          ) : null}

          {initials ? (
            <View
              style={styles.avatar}
              accessible
              accessibilityRole="text"
              accessibilityLabel={
                assigneeName ? `Assigned to ${assigneeName}` : `Assigned to ${initials}`
              }
            >
              <Text style={[styles.avatarText, numericText]}>{initials}</Text>
            </View>
          ) : (
            <Text style={styles.unassigned}>Unassigned</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const createStyles = (colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) => {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const isCardRow = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const rowRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 12 : isSky ? 20 : 0;
  const rowBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;

  return StyleSheet.create({
    row: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      paddingVertical: isSky ? spacing.lg : spacing.md,
      gap: spacing.sm,
      backgroundColor: isCardRow ? colors.surface : colors.background,
      borderRadius: rowRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 3 : isLagoon ? 1 : isSky ? 0 : 1,
      borderColor: rowBorderColor,
    },
    rowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    topLine: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    keycap: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: isRetro ? 2 : isComic ? 4 : isSketch ? 8 : isLagoon ? 8 : isInk ? 6 : isSky ? 9999 : radii.sm,
      borderWidth: isSky ? 0 : isRetro || isComic || isSketch || isInk ? 1.5 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isRetro
        ? colors.surfaceActive
        : isSky
          ? colors.tints?.inner || colors.background
          : colors.surface,
      marginTop: 2,
    },
    keyText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    title: {
      flex: 1,
      fontSize: 15,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    metaLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      flexWrap: 'wrap',
    },
    metaLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 1,
    },
    metaRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    githubIndicator: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.xs,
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
    unassigned: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
  });
};

export default IssueRow;
