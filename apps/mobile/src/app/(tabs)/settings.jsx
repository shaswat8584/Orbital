import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Folder,
  GitBranch,
  Key,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Tag,
  Trash2,
  Users,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { usePushStatus } from '../../lib/pushNotifications.js';
import { RetroDots } from '../../components/RetroDots.jsx';
import { idOf } from '../../lib/issues.js';
import { privacyPolicyUrl } from '../../lib/legal.js';
import {
  THEME_OPTIONS,
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../../lib/theme.js';

function invitationIdOf(inv) {
  return inv?.membershipId || inv?.id || inv?._id || null;
}

function workspaceInitials(name) {
  return String(name || 'W')
    .trim()
    .slice(0, 2)
    .toUpperCase();
}

export default function SettingsScreen() {
  const router = useRouter();
  const { user, apiClient, signOut, updateUser } = useAuth();
  const {
    workspaces,
    workspaceId,
    fetchError,
    retry,
    switchWorkspace,
    loadingWorkspaces,
  } = useWorkspace();
  const { colors, mode: currentThemeMode, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const push = usePushStatus();

  const currentUserId = idOf(user);
  const currentUserIdRef = useRef(currentUserId);
  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const savedName = user?.name ?? '';
  const savedTheme = user?.preferences?.theme || currentThemeMode || 'dark';

  // Invitations state
  const [invitations, setInvitations] = useState([]);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [invitationsError, setInvitationsError] = useState(null);
  const [pendingInvId, setPendingInvId] = useState(null);
  const [invRowErrors, setInvRowErrors] = useState({});
  const [refreshAfterAccept, setRefreshAfterAccept] = useState('idle'); // 'idle' | 'pending' | 'failed'
  const sawRefreshLoadingRef = useRef(false);

  // Profile form state
  const [nameInput, setNameInput] = useState(savedName);
  const [themeInput, setThemeInput] = useState(savedTheme);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [signingOut, setSigningOut] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState(null);

  const handleCheckUpdate = useCallback(async () => {
    if (checkingUpdate) return;
    if (!Updates.isEnabled) {
      setUpdateMessage({ tone: 'muted', text: 'OTA updates are disabled in local dev builds.' });
      return;
    }
    setCheckingUpdate(true);
    setUpdateMessage({ tone: 'muted', text: 'Checking for updates...' });
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!mountedRef.current) return;
      if (!check.isAvailable) {
        setUpdateMessage({ tone: 'success', text: 'You are on the latest update.' });
        return;
      }
      setUpdateMessage({ tone: 'muted', text: 'Downloading update...' });
      await Updates.fetchUpdateAsync();
      if (!mountedRef.current) return;
      setUpdateMessage({ tone: 'success', text: 'Update ready. Restart to apply.' });
      Alert.alert(
        'Update ready',
        'A new version has been downloaded. Restart Orbital now to apply it.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Restart now', onPress: () => Updates.reloadAsync() },
        ]
      );
    } catch (err) {
      if (mountedRef.current) {
        setUpdateMessage({
          tone: 'error',
          text: err?.message || 'Unable to check for updates.',
        });
      }
    } finally {
      if (mountedRef.current) {
        setCheckingUpdate(false);
      }
    }
  }, [checkingUpdate]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setNameInput(savedName);
  }, [savedName]);

  useEffect(() => {
    setThemeInput(savedTheme);
  }, [savedTheme]);

  // Track post-accept workspace refresh transition (loading true -> false).
  useEffect(() => {
    if (refreshAfterAccept !== 'pending') return;

    if (loadingWorkspaces) {
      sawRefreshLoadingRef.current = true;
      return;
    }

    if (fetchError?.workspaces) {
      setRefreshAfterAccept('failed');
      return;
    }

    if (sawRefreshLoadingRef.current) {
      sawRefreshLoadingRef.current = false;
      setRefreshAfterAccept('idle');
    }
  }, [fetchError?.workspaces, loadingWorkspaces, refreshAfterAccept]);

  const loadInvitations = useCallback(async () => {
    const requestUserId = currentUserIdRef.current;
    setInvitationsLoading(true);
    setInvitationsError(null);
    try {
      const data = await apiClient.get('/workspaces/invitations/my-pending');
      if (!mountedRef.current || requestUserId !== currentUserIdRef.current) return;
      setInvitations(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!mountedRef.current || requestUserId !== currentUserIdRef.current) return;
      setInvitationsError(err?.message || 'Unable to load pending invitations.');
    } finally {
      if (mountedRef.current && requestUserId === currentUserIdRef.current) {
        setInvitationsLoading(false);
      }
    }
  }, [apiClient]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  const handleInvitationAction = useCallback(
    async (invitation, action) => {
      const membershipId = invitationIdOf(invitation);
      if (!membershipId || pendingInvId) return;

      const requestUserId = currentUserIdRef.current;
      setPendingInvId(membershipId);
      setInvRowErrors((prev) => {
        const next = { ...prev };
        delete next[membershipId];
        return next;
      });

      try {
        await apiClient.post(
          `/workspaces/invitations/my-pending/${encodeURIComponent(membershipId)}/${action}`
        );
        if (!mountedRef.current || requestUserId !== currentUserIdRef.current) return;

        await loadInvitations();
        if (action === 'accept') {
          sawRefreshLoadingRef.current = false;
          setRefreshAfterAccept('pending');
          retry('workspaces');
        }
      } catch (err) {
        if (!mountedRef.current || requestUserId !== currentUserIdRef.current) return;
        setInvRowErrors((prev) => ({
          ...prev,
          [membershipId]:
            err?.message ||
            (action === 'accept'
              ? 'Unable to accept invitation.'
              : 'Unable to decline invitation.'),
        }));
      } finally {
        if (mountedRef.current && requestUserId === currentUserIdRef.current) {
          setPendingInvId(null);
        }
      }
    },
    [apiClient, loadInvitations, pendingInvId, retry]
  );

  const handleSaveProfile = useCallback(async () => {
    if (savingProfile) return;

    const trimmedName = nameInput.trim();
    const nameChanged = trimmedName !== savedName;
    const themeChanged = themeInput !== savedTheme;

    if (!nameChanged && !themeChanged) {
      setProfileError(null);
      setProfileSaved(false);
      return;
    }

    if (nameChanged && (trimmedName.length < 2 || trimmedName.length > 100)) {
      setProfileError('Display name must be between 2 and 100 characters.');
      setProfileSaved(false);
      return;
    }

    const payload = {};
    if (nameChanged) payload.name = trimmedName;
    if (themeChanged) payload.preferences = { theme: themeInput };

    const initiatingUserId = currentUserIdRef.current;
    setSavingProfile(true);
    setProfileError(null);
    setProfileSaved(false);

    try {
      const result = await apiClient.patch('/auth/me', payload);
      if (!mountedRef.current || initiatingUserId !== currentUserIdRef.current) return;
      if (result?.user && typeof updateUser === 'function') {
        updateUser(result.user);
      }
      setProfileSaved(true);
    } catch (err) {
      if (!mountedRef.current || initiatingUserId !== currentUserIdRef.current) return;
      setProfileError(err?.message || 'Unable to save profile changes.');
    } finally {
      if (mountedRef.current && initiatingUserId === currentUserIdRef.current) {
        setSavingProfile(false);
      }
    }
  }, [apiClient, nameInput, savedName, savedTheme, savingProfile, themeInput, updateUser]);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      if (mountedRef.current) {
        setSigningOut(false);
      }
    }
  }, [signOut, signingOut]);

  const hasProfileChanges = nameInput.trim() !== savedName || themeInput !== savedTheme;

  const pushStatusMeta = useMemo(() => {
    switch (push.status) {
      case 'enabled':
        return {
          title: 'Enabled',
          description: 'Push notifications are active for this device.',
          tone: colors.success,
        };
      case 'denied':
        return {
          title: 'Permission denied',
          description:
            'Notifications are blocked in device settings. Enable them for Orbital to receive alerts.',
          tone: colors.warning,
        };
      case 'unavailable':
        return {
          title: 'Unavailable',
          description:
            push.error ||
            'Push notifications require a configured EAS project ID on a physical device.',
          tone: colors.textMuted,
        };
      case 'error':
        return {
          title: 'Error',
          description: push.error || 'Unable to update push notification status.',
          tone: colors.danger,
        };
      case 'disabled':
        return {
          title: 'Disabled',
          description: 'Enable push notifications to receive alerts on this device.',
          tone: colors.textSecondary,
        };
      default:
        return {
          title: 'Not enabled',
          description: 'Enable push notifications to receive alerts on this device.',
          tone: colors.textSecondary,
        };
    }
  }, [colors, push.error, push.status]);

  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  return (
    <View style={styles.container}>
      <RetroDots />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
      {/* Workspace switcher */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Workspace</Text>
        <View style={styles.card}>
          {workspaces.length === 0 ? (
            <View style={styles.cardRow}>
              <Text style={styles.mutedText}>
                {fetchError?.workspaces
                  ? fetchError.workspaces
                  : 'You do not belong to any workspaces yet.'}
              </Text>
              {fetchError?.workspaces ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => retry('workspaces')}
                  style={styles.secondaryButton}
                >
                  <RefreshCw size={14} color={colors.textPrimary} strokeWidth={1.75} />
                  <Text style={styles.secondaryButtonText}>Retry</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            (() => {
              const activeWorkspace =
                workspaces.find((ws) => idOf(ws) === workspaceId) || workspaces[0];
              const otherWorkspaces = workspaces.filter(
                (ws) => idOf(ws) !== idOf(activeWorkspace)
              );
              const hasOthers = otherWorkspaces.length > 0;
              return (
                <>
                  <Pressable
                    onPress={() => {
                      if (hasOthers) setWorkspaceMenuOpen((open) => !open);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: workspaceMenuOpen }}
                    accessibilityLabel={`${activeWorkspace?.name || 'Workspace'}, current workspace`}
                    style={({ pressed }) => [
                      styles.workspaceRow,
                      styles.workspaceRowActive,
                      workspaceMenuOpen && hasOthers && styles.rowDivider,
                      pressed && hasOthers && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.monogram}>
                      <Text style={[styles.monogramText, numericText]}>
                        {workspaceInitials(activeWorkspace?.name)}
                      </Text>
                    </View>
                    <Text style={styles.workspaceName} numberOfLines={1}>
                      {activeWorkspace?.name || 'Workspace'}
                    </Text>
                    {hasOthers ? (
                      workspaceMenuOpen ? (
                        <ChevronUp size={16} color={colors.textPrimary} strokeWidth={2} />
                      ) : (
                        <ChevronDown size={16} color={colors.textPrimary} strokeWidth={2} />
                      )
                    ) : (
                      <Check size={16} color={colors.textPrimary} strokeWidth={2} />
                    )}
                  </Pressable>
                  {workspaceMenuOpen && hasOthers
                    ? otherWorkspaces.map((ws, index) => {
                        const id = idOf(ws);
                        const isLast = index === otherWorkspaces.length - 1;
                        return (
                          <Pressable
                            key={String(id)}
                            onPress={() => {
                              setWorkspaceMenuOpen(false);
                              switchWorkspace(id);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Switch to ${ws?.name || 'Workspace'}`}
                            style={({ pressed }) => [
                              styles.workspaceRow,
                              !isLast && styles.rowDivider,
                              pressed && styles.rowPressed,
                            ]}
                          >
                            <View style={styles.monogram}>
                              <Text style={[styles.monogramText, numericText]}>
                                {workspaceInitials(ws?.name)}
                              </Text>
                            </View>
                            <Text style={styles.workspaceName} numberOfLines={1}>
                              {ws?.name || 'Workspace'}
                            </Text>
                          </Pressable>
                        );
                      })
                    : null}
                </>
              );
            })()
          )}
        </View>
      </View>

      {/* Management */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Manage</Text>
        <View style={styles.card}>
          {[
            { label: 'Create workspace', route: '/workspaces/new', Icon: Plus },
            { label: 'Workspace settings', route: '/workspaces/settings', Icon: SlidersHorizontal },
            { label: 'Teams', route: '/teams', Icon: Users },
            { label: 'Projects', route: '/projects', Icon: Folder },
            { label: 'Labels', route: '/labels', Icon: Tag },
          ].map(({ label, route, Icon }, index, list) => {
            const isLast = index === list.length - 1;
            return (
              <Pressable
                key={route}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => router.push(route)}
                style={({ pressed }) => [
                  styles.navRow,
                  !isLast && styles.rowDivider,
                  pressed && styles.rowPressed,
                ]}
              >
                <Icon size={16} color={colors.textSecondary} strokeWidth={1.75} />
                <Text style={styles.navRowLabel}>{label}</Text>
                <ChevronRight size={16} color={colors.textMuted} strokeWidth={1.75} />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Integrations */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Integrations</Text>
        <View style={styles.card}>
          {[
            { label: 'GitHub integration', route: '/integrations/github', Icon: GitBranch },
            { label: 'API keys', route: '/integrations/api-keys', Icon: Key },
          ].map(({ label, route, Icon }, index, list) => {
            const isLast = index === list.length - 1;
            return (
              <Pressable
                key={route}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => router.push(route)}
                style={({ pressed }) => [
                  styles.navRow,
                  !isLast && styles.rowDivider,
                  pressed && styles.rowPressed,
                ]}
              >
                <Icon size={16} color={colors.textSecondary} strokeWidth={1.75} />
                <Text style={styles.navRowLabel}>{label}</Text>
                <ChevronRight size={16} color={colors.textMuted} strokeWidth={1.75} />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Pending invitations */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Pending invitations</Text>
          {invitationsLoading ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh invitations"
              onPress={loadInvitations}
              style={styles.iconAction}
            >
              <RefreshCw size={14} color={colors.textSecondary} strokeWidth={1.75} />
            </Pressable>
          )}
        </View>

        {refreshAfterAccept === 'failed' ? (
          <View style={styles.bannerCard}>
            <Text style={styles.bannerText}>
              Invitation accepted, but workspaces could not be refreshed.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                sawRefreshLoadingRef.current = false;
                setRefreshAfterAccept('pending');
                retry('workspaces');
              }}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Retry refresh</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.card}>
          {invitationsError ? (
            <View style={styles.cardRow}>
              <Text style={styles.errorText}>{invitationsError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={loadInvitations}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Retry</Text>
              </Pressable>
            </View>
          ) : invitations.length === 0 ? (
            <View style={styles.emptyInlineRow}>
              <Mail size={16} color={colors.textMuted} strokeWidth={1.75} />
              <Text style={styles.mutedText}>No pending invitations</Text>
            </View>
          ) : (
            invitations.map((inv, index) => {
              const membershipId = invitationIdOf(inv);
              const isBusy = pendingInvId === membershipId;
              const rowError = membershipId ? invRowErrors[membershipId] : null;
              const wsName =
                inv.workspaceName || inv.workspace?.name || 'Workspace invitation';
              const role = inv.role || 'member';
              const inviter =
                inv.invitedByName ||
                inv.inviterName ||
                inv.invitedBy?.name ||
                inv.invitedBy?.email ||
                null;
              const isLast = index === invitations.length - 1;

              return (
                <View
                  key={String(membershipId || index)}
                  style={[styles.invitationRow, !isLast && styles.rowDivider]}
                >
                  <View style={styles.invitationInfo}>
                    <Text style={styles.invitationWorkspace}>{wsName}</Text>
                    <Text style={styles.invitationMeta}>
                      {inviter ? `${role} · Invited by ${inviter}` : role}
                    </Text>
                    {rowError ? <Text style={styles.errorText}>{rowError}</Text> : null}
                  </View>

                  <View style={styles.invitationActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Accept invitation to ${wsName}`}
                      onPress={() => handleInvitationAction(inv, 'accept')}
                      disabled={isBusy || Boolean(pendingInvId)}
                      style={({ pressed }) => [
                        styles.primaryButtonSmall,
                        (isBusy || Boolean(pendingInvId)) && styles.buttonDisabled,
                        pressed && styles.buttonPressed,
                      ]}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.onAccent} />
                      ) : (
                        <Text style={styles.primaryButtonSmallText}>Accept</Text>
                      )}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Decline invitation to ${wsName}`}
                      onPress={() => handleInvitationAction(inv, 'decline')}
                      disabled={isBusy || Boolean(pendingInvId)}
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        (isBusy || Boolean(pendingInvId)) && styles.buttonDisabled,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      <Text style={styles.secondaryButtonText}>Decline</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </View>

      {/* Profile */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Profile</Text>
        <View style={styles.card}>
          <View style={styles.formField}>
            <Text style={styles.fieldLabel}>Display name</Text>
            <TextInput
              value={nameInput}
              onChangeText={(text) => {
                setNameInput(text);
                setProfileSaved(false);
                if (profileError) setProfileError(null);
              }}
              placeholder="Your name"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
              maxLength={100}
              accessibilityLabel="Display name"
              style={styles.textInput}
            />
          </View>

          <View style={[styles.formField, styles.rowDividerTop]}>
            <Text style={styles.fieldLabel}>Theme</Text>
            <View style={styles.segmentRow}>
              {THEME_OPTIONS.map((opt) => {
                const selected = themeInput === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setThemeInput(opt.value);
                      setProfileSaved(false);
                      if (profileError) setProfileError(null);
                    }}
                    style={[styles.segmentButton, selected && styles.segmentButtonActive]}
                  >
                    {opt.swatches ? (
                      <View style={styles.swatchRow}>
                        {opt.swatches.map((hex) => (
                          <View
                            key={hex}
                            style={[styles.swatchDot, { backgroundColor: hex }]}
                          />
                        ))}
                      </View>
                    ) : null}
                    <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.formFooter, styles.rowDividerTop]}>
            <View style={styles.formStatus}>
              {profileError ? (
                <Text style={styles.errorText}>{profileError}</Text>
              ) : profileSaved ? (
                <Text style={styles.successText}>Changes saved.</Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={handleSaveProfile}
              disabled={savingProfile || !hasProfileChanges}
              style={({ pressed }) => [
                styles.primaryButton,
                (savingProfile || !hasProfileChanges) && styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}
            >
              {savingProfile ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <Text style={styles.primaryButtonText}>Save changes</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      {/* GitHub profile */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>GitHub profile</Text>
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <GitBranch size={16} color={colors.textMuted} strokeWidth={1.75} />
            <Text style={styles.infoLabel}>Account</Text>
            <Text style={[styles.infoValue, numericText]}>
              {user?.githubUsername ? `@${user.githubUsername}` : 'Not connected'}
            </Text>
          </View>
        </View>
      </View>

      {/* Push notifications */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Push notifications</Text>
        <View style={styles.card}>
          <View style={styles.pushRow}>
            <View style={styles.pushHeader}>
              {push.enabled ? (
                <Bell size={16} color={pushStatusMeta.tone} strokeWidth={1.75} />
              ) : (
                <BellOff size={16} color={pushStatusMeta.tone} strokeWidth={1.75} />
              )}
              <Text style={styles.pushTitle}>{pushStatusMeta.title}</Text>
            </View>
            <Text style={styles.mutedText}>{pushStatusMeta.description}</Text>
            <View style={styles.pushActions}>
              {push.enabled ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={push.disable}
                  disabled={push.busy}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    push.busy && styles.buttonDisabled,
                    pressed && styles.rowPressed,
                  ]}
                >
                  {push.busy ? (
                    <ActivityIndicator size="small" color={colors.textPrimary} />
                  ) : (
                    <Text style={styles.secondaryButtonText}>Disable push</Text>
                  )}
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={push.enable}
                  disabled={push.busy || push.status === 'unavailable' || push.status === 'denied'}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    (push.busy ||
                      push.status === 'unavailable' ||
                      push.status === 'denied') &&
                      styles.buttonDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                >
                  {push.busy ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Enable push</Text>
                  )}
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Account */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            onPress={handleSignOut}
            disabled={signingOut}
            style={({ pressed }) => [
              styles.signOutRow,
              signingOut && styles.buttonDisabled,
              pressed && styles.rowPressed,
            ]}
          >
            {signingOut ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <LogOut size={16} color={colors.danger} strokeWidth={1.75} />
            )}
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Privacy policy"
            onPress={() => Linking.openURL(privacyPolicyUrl())}
            style={({ pressed }) => [styles.navRow, styles.rowDividerTop, pressed && styles.rowPressed]}
          >
            <Shield size={16} color={colors.textSecondary} strokeWidth={1.75} />
            <Text style={styles.navRowLabel}>Privacy policy</Text>
            <ChevronRight size={16} color={colors.textMuted} strokeWidth={1.75} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete account"
            onPress={() => router.push('/account/delete')}
            style={({ pressed }) => [styles.signOutRow, styles.rowDividerTop, pressed && styles.rowPressed]}
          >
            <Trash2 size={16} color={colors.danger} strokeWidth={1.75} />
            <Text style={styles.signOutText}>Delete account</Text>
          </Pressable>
        </View>
      </View>

      {/* App version */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>App</Text>
        <View style={styles.card}>
          <View style={[styles.infoRow, styles.rowDivider]}>
            <Text style={styles.infoLabel}>Version</Text>
            <Text style={[styles.infoValue, numericText]}>
              {`${Constants.expoConfig?.version ?? '1.0.0'}${
                Constants.nativeBuildVersion ? ` (${Constants.nativeBuildVersion})` : ''
              }`}
            </Text>
          </View>
          <View style={[styles.infoRow, styles.rowDivider]}>
            <Text style={styles.infoLabel}>Channel</Text>
            <Text style={[styles.infoValue, numericText]}>
              {Updates.channel || 'local'}
            </Text>
          </View>
          <View style={[styles.infoRow, styles.rowDivider]}>
            <Text style={styles.infoLabel}>Update</Text>
            <Text style={[styles.infoValue, numericText]}>
              {Updates.updateId ? Updates.updateId.slice(0, 8) : 'Embedded'}
            </Text>
          </View>
          <View style={styles.pushRow}>
            {updateMessage ? (
              <Text
                style={
                  updateMessage.tone === 'error'
                    ? styles.errorText
                    : updateMessage.tone === 'success'
                      ? styles.successText
                      : styles.mutedText
                }
              >
                {updateMessage.text}
              </Text>
            ) : null}
            <View style={styles.pushActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Check for updates"
                onPress={handleCheckUpdate}
                disabled={checkingUpdate}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  checkingUpdate && styles.buttonDisabled,
                  pressed && styles.rowPressed,
                ]}
              >
                {checkingUpdate ? (
                  <ActivityIndicator size="small" color={colors.textPrimary} />
                ) : (
                  <RefreshCw size={14} color={colors.textPrimary} strokeWidth={1.75} />
                )}
                <Text style={styles.secondaryButtonText}>
                  {checkingUpdate ? 'Updating...' : 'Check for updates'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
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

  return StyleSheet.create({
    flex: {
      flex: 1,
    },
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: spacing.lg,
      gap: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    section: {
      gap: spacing.sm,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 28,
    },
    sectionTitle: {
      fontSize: isRetro ? 16 : isSky ? 14 : 13,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      letterSpacing: isSky ? -0.2 : 0,
      color: isRetro ? colors.accent : isSky ? colors.textPrimary : colors.textSecondary,
    },
    iconAction: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.sm,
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
    cardRow: {
      padding: spacing.lg,
      gap: spacing.md,
      alignItems: 'flex-start',
    },
    bannerCard: {
      padding: spacing.md,
      borderRadius: isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : radii.lg,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    bannerText: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.warning,
    },
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    rowDividerTop: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    rowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    workspaceRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.md,
    },
    workspaceRowActive: {
      backgroundColor: colors.surfaceActive,
    },
    monogram: {
      width: 24,
      height: 24,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monogramText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    workspaceName: {
      flex: 1,
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    emptyInlineRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.sm,
    },
    invitationRow: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    invitationInfo: {
      gap: spacing.xs,
    },
    invitationWorkspace: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    invitationMeta: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    invitationActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    formField: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    textInput: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : radii.lg,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 15,
    },
    segmentRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    segmentButton: {
      flexBasis: '31%',
      flexGrow: 1,
      minHeight: minTouchTarget,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      borderWidth: isSky ? 0 : isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderRightWidth: isSky ? 0 : isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : 1,
      borderBottomWidth: isSky ? 0 : isRetro || isComic ? 3 : isSketch ? 2 : isInk ? 1.5 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    segmentButtonActive: {
      backgroundColor: isSky ? colors.tints?.sky || colors.surfaceActive : colors.surfaceActive,
      borderColor: isSky
        ? 'transparent'
        : isRetro || isComic || isSketch
          ? penColor
          : isInk
            ? edgeColor
            : colors.accent,
    },
    swatchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    swatchDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 0.5,
      borderColor: colors.border,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.textPrimary,
    },
    formFooter: {
      padding: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    formStatus: {
      flex: 1,
    },
    primaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: buttonRadius,
      backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: {
      fontSize: 14,
      fontWeight: isRetro ? '400' : useAccentFill ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    primaryButtonSmall: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: buttonRadius,
      backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonSmallText: {
      fontSize: 14,
      fontWeight: isRetro ? '400' : useAccentFill ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    secondaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: buttonRadius,
      borderWidth: isSky ? 0 : isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderRightWidth: isSky ? 0 : isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1,
      borderBottomWidth: isSky ? 0 : isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    secondaryButtonText: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    buttonPressed: {
      opacity: 0.85,
    },
    infoRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.sm,
    },
    navRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    navRowLabel: {
      flex: 1,
      fontSize: 15,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    infoLabel: {
      flex: 1,
      fontSize: 14,
      color: colors.textSecondary,
    },
    infoValue: {
      fontSize: 14,
      color: colors.textPrimary,
    },
    pushRow: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    pushHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    pushTitle: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    pushActions: {
      paddingTop: spacing.xs,
      alignItems: 'flex-start',
    },
    signOutRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.sm,
    },
    signOutText: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.danger,
    },
    mutedText: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
    },
    errorText: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.danger,
    },
    successText: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.success,
    },
  });
}
