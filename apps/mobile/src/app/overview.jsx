import { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ArrowRight,
  Folder,
  ListTodo,
  Settings,
  Shield,
  UserPlus,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { PixelSprite } from '../components/PixelSprite.jsx';
import { RetroDots } from '../components/RetroDots.jsx';
import { minTouchTarget, numericText, radii, spacing, useTheme } from '../lib/theme.js';

function formatRole(role) {
  if (!role) return 'Member';
  const raw = String(role).trim().toLowerCase();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export default function OverviewScreen({ inTab = false }) {
  const router = useRouter();
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const wsName = workspace?.name || 'Workspace';
  const wsSlug = workspace?.slug || 'workspace';
  const roleLabel = formatRole(workspace?.role || workspace?.currentRole || workspace?.userRole);

  const cards = [
    {
      key: 'issues',
      tabLabel: 'Issues',
      tintKey: 'lavender',
      sprite: 'parcel',
      icon: ListTodo,
      title: 'Issue tracking',
      description: 'Fast issue creation, customizable statuses, and structured workflows.',
      footer: 'Core workflow',
      route: '/(tabs)/index',
    },
    {
      key: 'projects',
      tabLabel: 'Projects',
      tintKey: 'mint',
      sprite: 'rocket',
      icon: Folder,
      title: 'Projects',
      description: 'Track project initiatives, owners, and progress calculated from linked issues.',
      footer: 'Initiatives',
      route: '/projects',
    },
    {
      key: 'people',
      tabLabel: 'People',
      tintKey: 'cream',
      sprite: 'letter',
      icon: Shield,
      title: 'Access & roles',
      description: 'Multi-tenant security boundaries isolating workspace members and permissions.',
      footer: 'Members & permissions',
      route: '/workspaces/settings',
    },
  ];

  const cardBg = (tintKey) => {
    if (isSky) return colors.tints?.[tintKey] || colors.surface;
    return colors.surface;
  };

  const tabBg = (tintKey) => colors.tints?.[tintKey] || colors.surfaceActive;

  return (
    <SafeAreaView
      edges={inTab ? [] : ['top', 'bottom']}
      style={[
        styles.container,
        !inTab && isRetro && { backgroundColor: colors.headerBg },
      ]}
    >
      {inTab ? null : (
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <ArrowLeft color={colors.textPrimary} size={16} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {`${wsName} / Overview`}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      )}

      <View style={styles.body}>
        <RetroDots />
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
        >
        {/* Mission log window card */}
        <View style={styles.windowCard}>
          {isRetro ? (
            <View style={styles.windowBar}>
              <Text style={styles.windowBarTitle}>Mission log</Text>
              <View style={styles.windowDots}>
                <View style={[styles.windowDot, { backgroundColor: '#A9D9BC' }]} />
                <View style={[styles.windowDot, { backgroundColor: '#F6BE96' }]} />
                <View style={[styles.windowDot, { backgroundColor: '#D9695F' }]} />
              </View>
            </View>
          ) : null}

          <View style={styles.windowBody}>
            <View style={styles.heroTopRow}>
              <View style={styles.badgesColumn}>
                <View style={styles.badgeRow}>
                  <View style={styles.statusBadge}>
                    <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
                    <Text style={styles.statusBadgeText}>Workspace active</Text>
                  </View>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleBadgeText}>{`Role: ${roleLabel}`}</Text>
                  </View>
                </View>

                <Text style={styles.wsTitle}>{wsName}</Text>
                <Text style={styles.subtitle}>
                  {`Logged in as ${user?.name || 'User'}${user?.email ? ` (${user.email})` : ''}`}
                </Text>
              </View>

              {isRetro ? (
                <View style={styles.retroScene}>
                  <PixelSprite name="planet" scale={3} />
                  <View style={styles.sceneRight}>
                    <PixelSprite name="star" scale={2} />
                    <PixelSprite name="rocket" scale={2.4} />
                  </View>
                </View>
              ) : null}
            </View>

            <View style={styles.heroActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/workspaces/settings')}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.buttonPressed,
                ]}
              >
                <UserPlus color={colors.onAccent} size={15} strokeWidth={1.75} />
                <Text style={styles.primaryButtonText}>Invite members</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(tabs)/settings')}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && styles.rowPressed,
                ]}
              >
                <Settings color={colors.textPrimary} size={15} strokeWidth={1.75} />
                <Text style={styles.secondaryButtonText}>Settings</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Folder cards */}
        <View style={styles.folderGrid}>
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <View key={card.key} style={styles.folderWrap}>
                {isRetro ? (
                  <View
                    style={[
                      styles.folderTab,
                      { backgroundColor: tabBg(card.tintKey) },
                    ]}
                  >
                    <Text style={styles.folderTabText}>{card.tabLabel}</Text>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(card.route)}
                  style={({ pressed }) => [
                    styles.folderCard,
                    { backgroundColor: cardBg(card.tintKey) },
                    isRetro && styles.folderCardRetro,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.folderCardTop}>
                    <View style={styles.cardIconBox}>
                      <Icon color={colors.textPrimary} size={16} strokeWidth={1.75} />
                    </View>
                    {isRetro ? <PixelSprite name={card.sprite} scale={2.4} /> : null}
                  </View>

                  <Text style={styles.cardTitle}>{card.title}</Text>
                  <Text style={styles.cardDescription}>{card.description}</Text>

                  <View style={styles.cardFooter}>
                    <Text style={styles.cardFooterText}>{card.footer}</Text>
                    <ArrowRight color={colors.textSecondary} size={15} strokeWidth={1.75} />
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Workspace details */}
        <View style={styles.detailsCard}>
          <Text style={styles.detailsHeading}>Workspace details</Text>
          <View style={styles.detailsGrid}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Slug identifier</Text>
              <View style={styles.detailPill}>
                <Text style={[styles.detailValue, numericText]}>{wsSlug}</Text>
              </View>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Membership role</Text>
              <View style={styles.detailPill}>
                <Text style={styles.detailValue}>{roleLabel}</Text>
              </View>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Data isolation</Text>
              <View style={styles.detailPill}>
                <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
                <Text style={styles.detailValue}>Enforced by server</Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const cardBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;
  const cardRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 16 : isSky ? 24 : isInk ? 16 : radii.xl;
  const cardBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1;
  const cardBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1;
  const cardBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 3 : isSky ? 0 : 1;
  const buttonRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.lg;
  const useAccentFill = isRetro || isSky || isInk || isSketch || isLagoon || isComic;
  const buttonBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : isLagoon ? colors.border : 'transparent';

  return StyleSheet.create({
    flex: { flex: 1 },
    body: {
      flex: 1,
      backgroundColor: colors.background,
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
      flex: 1,
      textAlign: 'center',
      color: colors.textPrimary,
      fontSize: isRetro ? 16 : isSky ? 17 : 15,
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
    content: {
      padding: spacing.lg,
      gap: spacing.xl,
      paddingBottom: spacing.xxxl,
    },
    windowCard: {
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: isSky ? colors.tints?.sky || colors.surface : colors.surface,
      overflow: 'hidden',
    },
    windowBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      backgroundColor: colors.tints?.sky || '#A9CBEE',
      borderBottomWidth: 2,
      borderBottomColor: colors.ink,
    },
    windowBarTitle: {
      fontSize: 13,
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    windowDots: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    windowDot: {
      width: 10,
      height: 10,
      borderWidth: 1.5,
      borderColor: colors.ink,
      borderRadius: 1,
    },
    windowBody: {
      padding: spacing.lg,
      gap: spacing.lg,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    badgesColumn: {
      flex: 1,
      gap: spacing.sm,
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: isRetro ? 3 : 9999,
      backgroundColor: isRetro ? colors.surfaceActive : isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    statusBadgeText: {
      fontSize: 11,
      color: colors.success,
      fontFamily: fonts.semibold,
      fontWeight: fonts.semibold ? '400' : '600',
    },
    roleBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: isRetro ? 3 : 9999,
      backgroundColor: isRetro ? colors.surfaceActive : isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
    },
    roleBadgeText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontFamily: fonts.medium,
      fontWeight: fonts.medium ? '400' : '500',
    },
    wsTitle: {
      fontSize: isRetro ? 28 : 24,
      color: isRetro ? colors.accent : colors.textPrimary,
      fontFamily: fonts.heading,
      fontWeight: fonts.heading ? '400' : '700',
    },
    subtitle: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textSecondary,
      fontFamily: fonts.body,
    },
    retroScene: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    sceneRight: {
      alignItems: 'flex-end',
      gap: 2,
    },
    heroActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    primaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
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
    primaryButtonText: {
      fontSize: 14,
      color: colors.onAccent,
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      fontWeight: fonts.semibold ? '400' : '600',
    },
    secondaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: buttonRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surface,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderRightWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderBottomWidth: isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
    },
    secondaryButtonText: {
      fontSize: 14,
      color: colors.textPrimary,
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      fontWeight: fonts.semibold ? '400' : '500',
    },
    buttonPressed: {
      opacity: 0.85,
    },
    rowPressed: {
      opacity: 0.9,
    },
    folderGrid: {
      gap: spacing.lg,
    },
    folderWrap: {
      alignItems: 'flex-start',
    },
    folderTab: {
      paddingHorizontal: spacing.md,
      paddingVertical: 4,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      borderWidth: 2,
      borderBottomWidth: 0,
      borderColor: colors.ink,
      marginBottom: -2,
      zIndex: 2,
    },
    folderTabText: {
      fontSize: 12,
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    folderCard: {
      width: '100%',
      padding: spacing.lg,
      gap: spacing.sm,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
    },
    folderCardRetro: {
      borderTopLeftRadius: 0,
    },
    folderCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    cardIconBox: {
      width: 34,
      height: 34,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : 12,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      fontSize: isRetro ? 17 : 16,
      color: colors.textPrimary,
      fontFamily: fonts.heading,
      fontWeight: fonts.heading ? '400' : '600',
    },
    cardDescription: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
      fontFamily: fonts.body,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: isRetro ? colors.border : isSky ? 'rgba(0,0,0,0.08)' : colors.border,
    },
    cardFooterText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontFamily: fonts.medium,
    },
    detailsCard: {
      padding: spacing.lg,
      gap: spacing.md,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
    },
    detailsHeading: {
      fontSize: isRetro ? 16 : 14,
      color: isRetro ? colors.accent : colors.textPrimary,
      fontFamily: fonts.heading,
      fontWeight: fonts.heading ? '400' : '600',
    },
    detailsGrid: {
      gap: spacing.sm,
    },
    detailItem: {
      padding: spacing.md,
      gap: spacing.xs,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      borderWidth: isSky ? 0 : isComic ? 1.5 : 1,
      borderColor: isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
    },
    detailLabel: {
      fontSize: 12,
      color: colors.textMuted,
      fontFamily: fonts.body,
    },
    detailPill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: isRetro ? 3 : 9999,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    detailValue: {
      fontSize: 13,
      color: colors.textPrimary,
      fontFamily: fonts.semibold,
      fontWeight: fonts.semibold ? '400' : '500',
    },
  });
}
