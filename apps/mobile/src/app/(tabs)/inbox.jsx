import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Bell, CheckCheck } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useInboxBadge } from './_layout.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import {
  formatRelativeTime,
  issueRoute,
  notificationBadgeLabel,
} from '../../lib/notifications.js';
import { minTouchTarget, numericText, radii, spacing, useTheme } from '../../lib/theme.js';

const PAGE_LIMIT = 30;

function notificationIdOf(item) {
  return item?.id ?? item?._id ?? null;
}

function isNotificationUnread(item) {
  if (!item) return false;
  if (typeof item.read === 'boolean') return !item.read;
  if (typeof item.isRead === 'boolean') return !item.isRead;
  return !item.readAt;
}

function dedupeNotifications(existing, incoming) {
  const seen = new Set();
  const merged = [];
  for (const item of existing) {
    const key = notificationIdOf(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  for (const item of incoming) {
    const key = notificationIdOf(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

function parseEnvelopeUnread(envelope) {
  const raw = envelope?.unreadCount ?? envelope?.meta?.unreadCount;
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) {
    return Math.floor(num);
  }
  return null;
}

export default function InboxScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const { workspaceId, workspacesLoaded, loadingWorkspaces, fetchError, retry } = useWorkspace();
  const { unreadCount, setUnreadCount } = useInboxBadge();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();

  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState(null);

  const generationRef = useRef(0);
  const appendingRef = useRef(false);
  const abortRef = useRef(null);
  const mountedRef = useRef(true);
  const hasMountedFocusRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, []);

  useEffect(() => {
    generationRef.current += 1;
    appendingRef.current = false;
    if (abortRef.current) {
      abortRef.current.abort();
    }
    setItems([]);
    setPage(1);
    setTotalPages(1);
    setError(null);
    setLoadMoreError(null);
    setActionError(null);
    setLoadingMore(false);
    setMarkingAll(false);
    setMarkingId(null);
  }, [workspaceId, filter]);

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
      const unreadOnly = filter === 'unread' ? 'true' : 'false';

      try {
        const envelope = await apiClient.requestEnvelope(
          `/workspaces/${encodeURIComponent(workspaceId)}/notifications?unreadOnly=${unreadOnly}&page=${targetPage}&limit=${PAGE_LIMIT}`,
          { signal }
        );

        if (!mountedRef.current || gen !== generationRef.current) return;

        const rows = Array.isArray(envelope?.data) ? envelope.data : [];
        const pagination = envelope?.pagination ?? {};
        const nextPage = Number(pagination.page) || targetPage;
        const nextTotalPages = Number(pagination.totalPages) || 1;
        const envelopeUnread = parseEnvelopeUnread(envelope);

        setPage(nextPage);
        setTotalPages(Math.max(1, nextTotalPages));

        if (envelopeUnread !== null) {
          setUnreadCount(envelopeUnread);
        } else if (filter === 'unread' && Number.isFinite(Number(pagination.total))) {
          setUnreadCount(Math.max(0, Math.floor(Number(pagination.total))));
        }

        if (mode === 'append') {
          setItems((prev) => dedupeNotifications(prev, rows));
        } else {
          setItems(dedupeNotifications([], rows));
        }
      } catch (err) {
        if (!mountedRef.current || err?.code === 'ABORTED' || gen !== generationRef.current) {
          return;
        }
        const message =
          err?.message || 'Unable to load notifications. Check your connection and retry.';
        if (mode === 'append') {
          setLoadMoreError(message);
        } else {
          setError(message);
        }
      } finally {
        if (mountedRef.current && gen === generationRef.current) {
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
    [apiClient, filter, setUnreadCount, workspaceId]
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
  }, [fetchPage, workspaceId]);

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
      retry?.('workspaces');
      return;
    }
    setActionError(null);
    fetchPage(1, { mode: 'refresh' });
  }, [fetchPage, retry, workspaceId]);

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

  const handleMarkAllRead = useCallback(async () => {
    if (!workspaceId || markingAll) return;
    const activeWsId = workspaceId;
    setMarkingAll(true);
    setActionError(null);

    try {
      await apiClient.post(`/workspaces/${encodeURIComponent(activeWsId)}/notifications/read-all`);
      if (!mountedRef.current || activeWsId !== workspaceIdRef.current) return;
      setUnreadCount(0);
      await fetchPageRef.current(1, { mode: 'refresh' });
    } catch (err) {
      if (!mountedRef.current || activeWsId !== workspaceIdRef.current) return;
      setActionError(err?.message || 'Unable to mark all notifications as read.');
    } finally {
      if (mountedRef.current && activeWsId === workspaceIdRef.current) {
        setMarkingAll(false);
      }
    }
  }, [apiClient, markingAll, setUnreadCount, workspaceId]);

  const handlePressNotification = useCallback(
    async (notification) => {
      const id = notificationIdOf(notification);
      if (!id || !workspaceId) return;

      const activeWsId = workspaceId;
      // Capture target route before marking read because PATCH lacks list enrichment.
      const targetRoute = issueRoute({
        issueId: notification.issueId,
        issueIdentifier: notification.issueIdentifier,
        workspaceId: activeWsId,
      });

      if (isNotificationUnread(notification)) {
        setMarkingId(id);
        setActionError(null);
        try {
          await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`);
          if (!mountedRef.current || activeWsId !== workspaceIdRef.current) return;
          await fetchPageRef.current(1, { mode: 'refresh' });
        } catch (err) {
          if (!mountedRef.current || activeWsId !== workspaceIdRef.current) return;
          setActionError(err?.message || 'Unable to mark notification as read.');
          setMarkingId(null);
          return;
        } finally {
          if (mountedRef.current && activeWsId === workspaceIdRef.current) {
            setMarkingId(null);
          }
        }
      }

      if (targetRoute && mountedRef.current && activeWsId === workspaceIdRef.current) {
        router.push(targetRoute);
      }
    },
    [apiClient, router, workspaceId]
  );

  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const renderItem = ({ item }) => {
    const id = notificationIdOf(item);
    const unread = isNotificationUnread(item);
    const badgeLabel = notificationBadgeLabel(item.type);
    const timestamp = formatRelativeTime(item.createdAt);
    const issueKey = item.issueIdentifier || null;
    const title = item.issueTitle || item.title || item.message || 'Issue update';
    const body = item.body || item.message || null;
    const showBody = body && body !== title;
    const isBusy = markingId === id;

    return (
      <Pressable
        onPress={() => handlePressNotification(item)}
        disabled={isBusy}
        accessibilityRole="button"
        accessibilityLabel={`${unread ? 'Unread, ' : ''}${badgeLabel}, ${title}`}
        style={({ pressed }) => [
          styles.row,
          unread && styles.rowUnread,
          pressed && styles.rowPressed,
        ]}
      >
        <View style={styles.rowHeader}>
          <View style={styles.rowMetaLeft}>
            <View style={[styles.unreadDot, !unread && styles.unreadDotHidden]} />
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{badgeLabel}</Text>
            </View>
            {issueKey ? (
              <View style={styles.keycap}>
                <Text style={[styles.keycapText, numericText]}>{issueKey}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.rowMetaRight}>
            {isBusy ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Text style={[styles.timeText, numericText]}>{timestamp}</Text>
            )}
          </View>
        </View>

        <Text style={[styles.rowTitle, unread && styles.rowTitleUnread]} numberOfLines={2}>
          {title}
        </Text>

        {showBody ? (
          <Text style={styles.rowBody} numberOfLines={2}>
            {body}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  const renderEmpty = () => {
    if (loading && items.length === 0) {
      return (
        <View style={styles.centeredState}>
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={styles.mutedText}>Loading notifications</Text>
        </View>
      );
    }

    if (error && items.length === 0) {
      return (
        <EmptyState
          icon={Bell}
          title="Unable to load notifications"
          message={error}
          actionLabel="Retry"
          onAction={() => fetchPage(1, { mode: 'load' })}
        />
      );
    }

    return (
      <EmptyState
        icon={Bell}
        title={filter === 'unread' ? 'No unread notifications' : 'All caught up'}
        message={
          filter === 'unread'
            ? 'New mentions, comments, and assignments appear here.'
            : 'Notifications for comments, assignments, and updates appear here.'
        }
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

  if (fetchError?.workspaces && !workspaceId) {
    return (
      <View style={[styles.container, styles.paddedState]}>
        <EmptyState
          icon={Bell}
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
          icon={Bell}
          title="No workspace selected"
          message="Accept an invitation or join a workspace in Settings to view notifications."
          actionLabel="Open settings"
          onAction={() => router.push('/settings')}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <RetroDots />
      <View style={styles.toolbar}>
        <View style={styles.segmentRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: filter === 'all' }}
            onPress={() => setFilter('all')}
            style={[styles.segmentButton, filter === 'all' && styles.segmentButtonActive]}
          >
            <Text style={[styles.segmentText, filter === 'all' && styles.segmentTextActive]}>
              All
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: filter === 'unread' }}
            onPress={() => setFilter('unread')}
            style={[styles.segmentButton, filter === 'unread' && styles.segmentButtonActive]}
          >
            <Text style={[styles.segmentText, filter === 'unread' && styles.segmentTextActive]}>
              Unread
            </Text>
            {unreadCount > 0 ? (
              <Text style={[styles.segmentCount, numericText]}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            ) : null}
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mark all read"
          onPress={handleMarkAllRead}
          disabled={markingAll || unreadCount === 0}
          style={({ pressed }) => [
            styles.markAllButton,
            (markingAll || unreadCount === 0) && styles.buttonDisabled,
            pressed && styles.markAllButtonPressed,
          ]}
        >
          {markingAll ? (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          ) : (
            <CheckCheck size={14} color={colors.textSecondary} strokeWidth={1.75} />
          )}
          <Text style={styles.markAllText}>Mark all read</Text>
        </Pressable>
      </View>

      {actionError ? (
        <View style={styles.inlineBanner}>
          <Text style={styles.inlineBannerText}>{actionError}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss error"
            onPress={() => setActionError(null)}
            style={styles.bannerAction}
          >
            <Text style={styles.bannerActionText}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}

      {error && items.length > 0 ? (
        <View style={styles.inlineBanner}>
          <Text style={styles.inlineBannerText}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleRefresh}
            style={styles.bannerAction}
          >
            <Text style={styles.bannerActionText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item, idx) => String(notificationIdOf(item) || idx)}
        renderItem={renderItem}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.footerLoader}>
              <ActivityIndicator color={colors.accent} size="small" />
            </View>
          ) : loadMoreError ? (
            <View style={styles.footerError}>
              <Text style={styles.footerErrorText}>{loadMoreError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setLoadMoreError(null);
                  fetchPage(page + 1, { mode: 'append' });
                }}
                style={styles.footerRetryButton}
              >
                <Text style={styles.footerRetryText}>Load more</Text>
              </Pressable>
            </View>
          ) : null
        }
        contentContainerStyle={
          items.length === 0 ? styles.emptyListContent : styles.listContent
        }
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
    </View>
  );
}

function createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const isCardList = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const borderAccent = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;
  const controlRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isSky || isInk ? 9999 : radii.lg;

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
    paddedState: {
      padding: spacing.lg,
      justifyContent: 'center',
    },
    mutedText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: isCardList && !isSky ? 'transparent' : isSky ? colors.background : colors.surface,
      borderBottomWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomColor: borderAccent,
      gap: spacing.sm,
    },
    segmentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isCardList ? colors.surface : colors.background,
      borderRadius: controlRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderColor: borderAccent,
      padding: isCardList ? spacing.xs : 2,
      gap: isCardList ? spacing.xs : 2,
    },
    segmentButton: {
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: isRetro ? 2 : isComic ? 4 : isSketch ? 8 : isLagoon ? 10 : isSky || isInk ? 9999 : radii.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    segmentButtonActive: {
      backgroundColor: isRetro || isComic || isSketch
        ? colors.accentFill
        : isSky
          ? colors.tints?.inner || colors.surfaceActive
          : colors.surfaceActive,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: isRetro ? '400' : isSky ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: isRetro || isComic || isSketch ? colors.onAccent : colors.textPrimary,
    },
    segmentCount: {
      fontSize: 11,
      fontWeight: '600',
      color: isRetro || isComic || isSketch ? colors.onAccent : colors.textSecondary,
    },
    markAllButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: controlRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderColor: borderAccent,
      backgroundColor: isCardList ? colors.surface : colors.background,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    markAllButtonPressed: {
      backgroundColor: colors.surfaceHover,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    markAllText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    inlineBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: spacing.md,
    },
    inlineBannerText: {
      flex: 1,
      fontSize: 13,
      color: colors.danger,
    },
    bannerAction: {
      minHeight: minTouchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    bannerActionText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.accent,
    },
    listContent: {
      paddingHorizontal: isCardList ? spacing.lg : 0,
      paddingTop: isCardList ? spacing.sm : 0,
      gap: isCardList ? spacing.sm : 0,
      paddingBottom: spacing.xl,
    },
    emptyListContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: spacing.lg,
    },
    row: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      paddingVertical: isSky ? spacing.lg : spacing.md,
      gap: spacing.xs,
      backgroundColor: isCardList ? colors.surface : colors.background,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 12 : isSky ? 20 : 0,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 3 : isLagoon ? 1 : isSky ? 0 : 1,
      borderColor: borderAccent,
    },
    rowUnread: {
      backgroundColor: isRetro
        ? colors.surfaceActive
        : isSky
          ? colors.tints?.sky || colors.surface
          : colors.surface,
    },
    rowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    rowHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    rowMetaLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 1,
    },
    rowMetaRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.accent,
    },
    unreadDotHidden: {
      backgroundColor: 'transparent',
    },
    typeBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: isComic ? 4 : isSketch ? 8 : isSky ? 9999 : radii.sm,
      borderWidth: isSky ? 0 : isComic || isSketch || isInk ? 1.5 : 1,
      borderColor: isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
    },
    typeBadgeText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    keycap: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: isComic ? 4 : isSketch ? 8 : isSky ? 9999 : radii.sm,
      borderWidth: isSky ? 0 : isComic || isSketch || isInk ? 1.5 : 1,
      borderColor: isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.surfaceHover : colors.surfaceHover,
    },
    keycapText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    timeText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    rowTitle: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.body ? '400' : '400',
      fontFamily: fonts.body,
      color: colors.textSecondary,
      paddingLeft: spacing.lg,
    },
    rowTitleUnread: {
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    rowBody: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textMuted,
      paddingLeft: spacing.lg,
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
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    footerRetryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      justifyContent: 'center',
      borderRadius: isSky ? 9999 : radii.lg,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    footerRetryText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textPrimary,
    },
  });
}
