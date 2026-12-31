import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Plus,
  Users,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { idOf } from '../../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../../lib/theme.js';

const KEY_REGEX = /^[A-Z][A-Z0-9]{1,5}$/;

function suggestTeamKey(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  const words = trimmed.split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w));
  if (words.length >= 2) {
    const initials = words
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, '').charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 6);
    if (KEY_REGEX.test(initials)) return initials;
  }
  const clean = trimmed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const firstLetterIdx = clean.search(/[A-Z]/);
  if (firstLetterIdx === -1) return '';
  return clean.slice(firstLetterIdx, firstLetterIdx + 3);
}

function formatRole(role) {
  if (!role) return null;
  const str = String(role);
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export default function TeamsScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const {
    workspaceId,
    workspace,
    teams,
    teamsReady,
    fetchError,
    retry,
  } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState(null);

  // Create team modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const submitLockRef = useRef(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      retry('teams');
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  }, [retry]);

  const openCreateModal = useCallback(() => {
    setName('');
    setKey('');
    setKeyTouched(false);
    setDescription('');
    setCreateError(null);
    setCreateOpen(true);
  }, []);

  const closeCreateModal = useCallback(() => {
    if (creating) return;
    setCreateOpen(false);
    setCreateError(null);
  }, [creating]);

  const handleNameChange = useCallback(
    (text) => {
      setName(text);
      if (!keyTouched) {
        setKey(suggestTeamKey(text));
      }
      if (createError) setCreateError(null);
    },
    [createError, keyTouched]
  );

  const handleKeyChange = useCallback(
    (text) => {
      setKeyTouched(true);
      const cleaned = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      setKey(cleaned);
      if (createError) setCreateError(null);
    },
    [createError]
  );

  const handleCreateTeam = useCallback(async () => {
    if (submitLockRef.current || !workspaceId) return;

    const trimmedName = name.trim();
    const formattedKey = key.trim().toUpperCase();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2) {
      setCreateError('Team name must be at least 2 characters.');
      return;
    }
    if (trimmedName.length > 80) {
      setCreateError('Team name must be 80 characters or fewer.');
      return;
    }
    if (!KEY_REGEX.test(formattedKey)) {
      setCreateError('Team key must be 2 to 6 uppercase letters or numbers starting with a letter.');
      return;
    }
    if (trimmedDescription.length > 500) {
      setCreateError('Description must be 500 characters or fewer.');
      return;
    }

    submitLockRef.current = true;
    setCreating(true);
    setCreateError(null);

    try {
      await apiClient.post(`/workspaces/${encodeURIComponent(workspaceId)}/teams`, {
        name: trimmedName,
        key: formattedKey,
        description: trimmedDescription,
      });
      retry('teams');
      setCreateOpen(false);
      setName('');
      setKey('');
      setKeyTouched(false);
      setDescription('');
      setNotice('Team created.');
    } catch (err) {
      setCreateError(err?.message || 'Unable to create team. Check your input and try again.');
    } finally {
      submitLockRef.current = false;
      setCreating(false);
    }
  }, [apiClient, description, key, name, retry, workspaceId]);

  const teamsList = Array.isArray(teams) ? teams : [];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <RetroDots maskTop />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}
          >
            <ArrowLeft size={18} color={colors.textPrimary} strokeWidth={1.75} />
          </Pressable>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Teams
            </Text>
            {workspace?.name ? (
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {workspace.name}
              </Text>
            ) : null}
          </View>
        </View>

        <Pressable
          onPress={openCreateModal}
          disabled={!workspaceId}
          accessibilityRole="button"
          accessibilityLabel="New team"
          style={({ pressed }) => [
            styles.primaryHeaderButton,
            !workspaceId && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}
        >
          <Plus size={16} color={colors.onAccent} strokeWidth={2} />
          <Text style={styles.primaryHeaderText}>New team</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {notice ? (
          <View style={styles.noticeBanner}>
            <Check size={16} color={colors.success} strokeWidth={2} />
            <Text style={styles.noticeText}>{notice}</Text>
            <Pressable
              onPress={() => setNotice(null)}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notice"
              style={styles.dismissButton}
            >
              <X size={16} color={colors.textMuted} strokeWidth={1.75} />
            </Pressable>
          </View>
        ) : null}

        {fetchError?.teams ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
            <Text style={styles.errorText}>{fetchError.teams}</Text>
            <Pressable
              onPress={() => retry('teams')}
              accessibilityRole="button"
              accessibilityLabel="Retry loading teams"
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {!teamsReady && !fetchError?.teams ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.loadingText}>Loading teams</Text>
          </View>
        ) : teamsList.length === 0 ? (
          <EmptyState
            icon={Users}
            sprite="planet"
            title="No teams yet"
            message="Create a team to organize issues, members, and custom workflow statuses."
            actionLabel="New team"
            onAction={openCreateModal}
          />
        ) : (
          <View style={styles.list}>
            {teamsList.map((team) => {
              const teamId = idOf(team);
              const memberCount = Number(team?.memberCount ?? 0);
              const statusCount = Array.isArray(team?.statuses) ? team.statuses.length : 0;
              const roleLabel = formatRole(team?.userRole);

              return (
                <Pressable
                  key={teamId || team.key}
                  onPress={() => {
                    if (!teamId) return;
                    setNotice(null);
                    router.push(`/teams/${encodeURIComponent(teamId)}`);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Open team ${team.name}`}
                  style={({ pressed }) => [styles.teamCard, pressed && styles.cardPressed]}
                >
                  <View style={styles.teamCardTop}>
                    <View style={styles.keyBadge}>
                      <Text style={styles.keyBadgeText}>{team.key}</Text>
                    </View>

                    <View style={styles.teamTextWrap}>
                      <Text style={styles.teamName} numberOfLines={1}>
                        {team.name}
                      </Text>
                      {team.description ? (
                        <Text style={styles.teamDescription} numberOfLines={2}>
                          {team.description}
                        </Text>
                      ) : (
                        <Text style={styles.teamDescriptionMuted} numberOfLines={1}>
                          No description
                        </Text>
                      )}
                    </View>

                    <ChevronRight size={18} color={colors.textMuted} strokeWidth={1.75} />
                  </View>

                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>
                      <Text style={styles.metaNumber}>{memberCount}</Text>{' '}
                      {memberCount === 1 ? 'member' : 'members'}
                    </Text>
                    <View style={styles.metaDot} />
                    <Text style={styles.metaText}>
                      <Text style={styles.metaNumber}>{statusCount}</Text>{' '}
                      {statusCount === 1 ? 'status' : 'statuses'}
                    </Text>
                    {roleLabel ? (
                      <>
                        <View style={styles.metaDot} />
                        <View style={styles.rolePill}>
                          <Text style={styles.rolePillText}>{roleLabel}</Text>
                        </View>
                      </>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={closeCreateModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={closeCreateModal}
            accessibilityRole="button"
            accessibilityLabel="Close dialog"
          />

          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create team</Text>
              <Pressable
                onPress={closeCreateModal}
                disabled={creating}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [
                  styles.modalCloseButton,
                  pressed && styles.cardPressed,
                ]}
              >
                <X size={18} color={colors.textSecondary} strokeWidth={1.75} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
            >
              {createError ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                  <Text style={styles.errorText}>{createError}</Text>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Team name</Text>
                <TextInput
                  value={name}
                  onChangeText={handleNameChange}
                  placeholder="Platform engineering"
                  placeholderTextColor={colors.textMuted}
                  maxLength={80}
                  editable={!creating}
                  style={styles.input}
                  accessibilityLabel="Team name"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Team key</Text>
                <TextInput
                  value={key}
                  onChangeText={handleKeyChange}
                  placeholder="PLT"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={6}
                  editable={!creating}
                  style={[styles.input, styles.keyInput]}
                  accessibilityLabel="Team key"
                />
                <Text style={styles.helperText}>
                  2 to 6 uppercase letters or numbers starting with a letter. Keys cannot be changed later.
                </Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Description</Text>
                <TextInput
                  value={description}
                  onChangeText={(text) => {
                    setDescription(text);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="Optional scope or ownership details"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  textAlignVertical="top"
                  maxLength={500}
                  editable={!creating}
                  style={styles.textArea}
                  accessibilityLabel="Description"
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                onPress={closeCreateModal}
                disabled={creating}
                style={[styles.secondaryButton, creating && styles.buttonDisabled]}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateTeam}
                disabled={creating}
                style={[styles.primaryButton, creating && styles.buttonDisabled]}
                accessibilityRole="button"
                accessibilityLabel="Create team"
              >
                {creating ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Text style={styles.primaryButtonText}>Create team</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  const buttonRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.md;
  const buttonBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : isLagoon ? colors.border : 'transparent';
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : isSky ? 16 : radii.md;
  const outlineBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1;
  const outlineBorderRightWidth = isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : 1;
  const outlineBorderBottomWidth = isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : 1;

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
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flex: 1,
      minWidth: 0,
    },
    headerTitleWrap: {
      flex: 1,
      minWidth: 0,
    },
    headerTitle: {
      color: colors.textPrimary,
      fontSize: isRetro ? 20 : isSky ? 20 : 16,
      lineHeight: 24,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
    },
    headerSubtitle: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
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
    primaryHeaderButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: buttonRadius,
      backgroundColor: accentBg,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
    },
    primaryHeaderText: {
      color: colors.onAccent,
      fontSize: 13,
      lineHeight: 18,
      fontWeight: isRetro ? '400' : fonts.semibold ? '400' : isSky ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
    },
    content: {
      padding: spacing.lg,
      gap: spacing.md,
      paddingBottom: spacing.xxxl,
    },
    loadingWrap: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    loadingText: {
      color: colors.textSecondary,
      fontSize: 14,
      fontFamily: fonts.body,
    },
    list: {
      gap: spacing.md,
    },
    teamCard: {
      backgroundColor: colors.surface,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      padding: spacing.lg,
      gap: spacing.md,
    },
    cardPressed: {
      backgroundColor: colors.surfaceHover,
    },
    teamCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    keyBadge: {
      minWidth: 52,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.md,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyBadgeText: {
      ...numericText,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    teamTextWrap: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    teamName: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    teamDescription: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    teamDescriptionMuted: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    metaText: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    metaNumber: {
      ...numericText,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    metaDot: {
      width: 3,
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.textMuted,
    },
    rolePill: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: isSky ? 9999 : radii.sm,
      backgroundColor: colors.surfaceActive,
      borderWidth: isRetro ? 1 : 0,
      borderColor: isRetro ? colors.ink : 'transparent',
    },
    rolePillText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    noticeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      backgroundColor: colors.surface,
      borderWidth: outlineBorderWidth,
      borderColor: colors.success,
    },
    noticeText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 13,
      fontFamily: fonts.body,
    },
    dismissButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.sm,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      backgroundColor: colors.surface,
      borderWidth: outlineBorderWidth,
      borderColor: colors.danger,
    },
    errorText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
    },
    retryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.sm,
      justifyContent: 'center',
    },
    retryText: {
      color: colors.textPrimary,
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
    },
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    modalBackdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    modalSheet: {
      maxHeight: '88%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: cardRadius,
      borderTopRightRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderBottomWidth: 0,
      borderColor: cardBorderColor,
      overflow: 'hidden',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: spacing.lg,
      paddingRight: spacing.xs,
      minHeight: minTouchTarget + spacing.sm,
      borderBottomWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderBottomColor: cardBorderColor,
    },
    modalTitle: {
      fontSize: 16,
      lineHeight: 22,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    modalCloseButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radii.md,
    },
    modalBody: {
      padding: spacing.lg,
      gap: spacing.lg,
    },
    fieldGroup: {
      gap: spacing.sm,
    },
    label: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    helperText: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    input: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: inputRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
      color: colors.textPrimary,
      fontSize: 15,
      fontFamily: fonts.body,
    },
    keyInput: {
      ...numericText,
    },
    textArea: {
      minHeight: 96,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: inputRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
    },
    modalFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      padding: spacing.md,
      borderTopWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderTopColor: cardBorderColor,
      backgroundColor: colors.surface,
    },
    secondaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surfaceHover,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
    },
    secondaryButtonText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    primaryButton: {
      minHeight: minTouchTarget,
      minWidth: 112,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      backgroundColor: accentBg,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
    },
    primaryButtonText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: isRetro ? '400' : fonts.semibold ? '400' : isSky ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    buttonPressed: {
      opacity: 0.85,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
  });
}
