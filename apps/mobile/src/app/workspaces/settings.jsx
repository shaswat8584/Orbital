import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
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
  Copy,
  Link2,
  Mail,
  RefreshCw,
  Trash2,
  UserPlus,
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

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const ROLE_OPTIONS = [
  { value: 'member', label: 'Member', subtitle: 'Can view and work on assigned teams' },
  { value: 'admin', label: 'Admin', subtitle: 'Can manage workspace settings and members' },
];

function roleLabel(role) {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  return 'Member';
}

function initialsOf(nameOrEmail) {
  return String(nameOrEmail || 'M')
    .trim()
    .slice(0, 2)
    .toUpperCase();
}

function buildInviteUrl(token) {
  if (!token) return '';
  const webBase = process.env.EXPO_PUBLIC_WEB_URL || process.env.EXPO_PUBLIC_APP_URL || '';
  const normalizedBase = webBase.replace(/\/+$/, '');
  return normalizedBase ? `${normalizedBase}/invite/${token}` : `/invite/${token}`;
}

export default function WorkspaceSettingsScreen() {
  const router = useRouter();
  const { user, apiClient } = useAuth();
  const { workspaceId, workspace: contextWorkspace, retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const currentUserId = idOf(user);
  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Workspace details state
  const [workspaceData, setWorkspaceData] = useState(contextWorkspace || null);
  const [currentRole, setCurrentRole] = useState(contextWorkspace?.role || 'member');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [nameInput, setNameInput] = useState(contextWorkspace?.name || '');
  const [slugInput, setSlugInput] = useState(contextWorkspace?.slug || '');
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState(null);
  const [detailsSaved, setDetailsSaved] = useState(false);

  // Members state
  const [members, setMembers] = useState([]);
  const [membersError, setMembersError] = useState(null);
  const [busyMemberId, setBusyMemberId] = useState(null);
  const [rolePickerMember, setRolePickerMember] = useState(null);
  const [memberActionError, setMemberActionError] = useState(null);

  // Invite by email state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [showInviteRolePicker, setShowInviteRolePicker] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteError, setInviteError] = useState(null);
  const [inviteSuccess, setInviteSuccess] = useState(null);
  const [lastInviteToken, setLastInviteToken] = useState(null);

  // Reusable invite link state
  const [inviteLink, setInviteLink] = useState(null);
  const [inviteLinkLoading, setInviteLinkLoading] = useState(false);
  const [inviteLinkBusy, setInviteLinkBusy] = useState(false);
  const [inviteLinkError, setInviteLinkError] = useState(null);
  const [inviteLinkNotice, setInviteLinkNotice] = useState(null);

  const canManage = currentRole === 'owner' || currentRole === 'admin';

  const activeMembers = useMemo(
    () => members.filter((m) => m.status !== 'invited'),
    [members]
  );
  const pendingInvites = useMemo(
    () => members.filter((m) => m.status === 'invited'),
    [members]
  );

  const fetchAll = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!workspaceId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const seq = (loadSeqRef.current += 1);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      setMembersError(null);
      setInviteLinkError(null);

      try {
        const wsResult = await apiClient.get(`/workspaces/${encodeURIComponent(workspaceId)}`);
        if (!mountedRef.current || seq !== loadSeqRef.current) return;

        const ws = wsResult?.workspace || wsResult;
        const role = wsResult?.currentRole || ws?.role || 'member';
        setWorkspaceData(ws);
        setCurrentRole(role);
        setNameInput(ws?.name || '');
        setSlugInput(ws?.slug || '');

        const membersPromise = apiClient
          .get(`/workspaces/${encodeURIComponent(workspaceId)}/members`)
          .then((list) => {
            if (!mountedRef.current || seq !== loadSeqRef.current) return;
            setMembers(Array.isArray(list) ? list : []);
          })
          .catch((err) => {
            if (!mountedRef.current || seq !== loadSeqRef.current) return;
            setMembersError(err?.message || 'Unable to load members.');
          });

        const linkPromise =
          role === 'owner' || role === 'admin'
            ? (async () => {
                setInviteLinkLoading(true);
                try {
                  const res = await apiClient.get(
                    `/workspaces/${encodeURIComponent(workspaceId)}/invite-link`
                  );
                  if (!mountedRef.current || seq !== loadSeqRef.current) return;
                  setInviteLink(res?.link || null);
                } catch (err) {
                  if (!mountedRef.current || seq !== loadSeqRef.current) return;
                  setInviteLinkError(err?.message || 'Unable to load invite link.');
                } finally {
                  if (mountedRef.current && seq === loadSeqRef.current) {
                    setInviteLinkLoading(false);
                  }
                }
              })()
            : Promise.resolve().then(() => {
                if (!mountedRef.current || seq !== loadSeqRef.current) return;
                setInviteLink(null);
              });

        await Promise.all([membersPromise, linkPromise]);
      } catch (err) {
        if (!mountedRef.current || seq !== loadSeqRef.current) return;
        setLoadError(err?.message || 'Unable to load workspace settings.');
      } finally {
        if (mountedRef.current && seq === loadSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiClient, workspaceId]
  );

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/settings');
    }
  }, [router]);

  const savedName = workspaceData?.name || '';
  const savedSlug = workspaceData?.slug || '';
  const hasDetailsChanges =
    nameInput.trim() !== savedName || slugInput.trim().toLowerCase() !== savedSlug;

  const handleSaveDetails = useCallback(async () => {
    if (!canManage || !workspaceId || savingDetails) return;

    const trimmedName = nameInput.trim();
    const trimmedSlug = slugInput.trim().toLowerCase();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setDetailsError('Workspace name must be between 2 and 80 characters.');
      setDetailsSaved(false);
      return;
    }

    if (trimmedSlug && !SLUG_REGEX.test(trimmedSlug)) {
      setDetailsError('Slug must use lowercase letters, numbers, and single hyphens.');
      setDetailsSaved(false);
      return;
    }

    const payload = {};
    if (trimmedName !== savedName) payload.name = trimmedName;
    if (trimmedSlug && trimmedSlug !== savedSlug) payload.slug = trimmedSlug;

    if (Object.keys(payload).length === 0) return;

    setSavingDetails(true);
    setDetailsError(null);
    setDetailsSaved(false);

    try {
      const res = await apiClient.patch(
        `/workspaces/${encodeURIComponent(workspaceId)}`,
        payload
      );
      if (!mountedRef.current) return;
      const updated = res?.workspace || res;
      setWorkspaceData(updated);
      setNameInput(updated?.name || trimmedName);
      setSlugInput(updated?.slug || trimmedSlug);
      setDetailsSaved(true);
      retry('workspaces');
    } catch (err) {
      if (!mountedRef.current) return;
      setDetailsError(err?.message || 'Unable to update workspace details.');
    } finally {
      if (mountedRef.current) {
        setSavingDetails(false);
      }
    }
  }, [apiClient, canManage, nameInput, retry, savedName, savedSlug, savingDetails, slugInput, workspaceId]);

  const handleSendInvite = useCallback(async () => {
    if (!canManage || !workspaceId || sendingInvite) return;

    const email = inviteEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setInviteError('Enter a valid email address.');
      setInviteSuccess(null);
      return;
    }

    setSendingInvite(true);
    setInviteError(null);
    setInviteSuccess(null);
    setLastInviteToken(null);

    try {
      const res = await apiClient.post(
        `/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
        { email, role: inviteRole }
      );
      if (!mountedRef.current) return;

      setInviteEmail('');
      setInviteRole('member');
      setInviteSuccess(`Invitation created for ${email}.`);
      setLastInviteToken(res?.invitationToken || null);
      retry('members');
      const list = await apiClient.get(
        `/workspaces/${encodeURIComponent(workspaceId)}/members`
      );
      if (mountedRef.current && Array.isArray(list)) {
        setMembers(list);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setInviteError(err?.message || 'Unable to send invitation.');
    } finally {
      if (mountedRef.current) {
        setSendingInvite(false);
      }
    }
  }, [apiClient, canManage, inviteEmail, inviteRole, retry, sendingInvite, workspaceId]);

  const handleShareUrl = useCallback(async (url, label) => {
    if (!url) return;
    try {
      await Share.share({ message: url });
      if (mountedRef.current && label) {
        label('Ready to share');
      }
    } catch (err) {
      if (mountedRef.current && err?.message) {
        setInviteLinkError(err.message);
      }
    }
  }, []);

  const handleCreateOrResetInviteLink = useCallback(
    async (isReset) => {
      if (!canManage || !workspaceId || inviteLinkBusy) return;

      const execute = async () => {
        setInviteLinkBusy(true);
        setInviteLinkError(null);
        setInviteLinkNotice(null);
        try {
          const res = await apiClient.post(
            `/workspaces/${encodeURIComponent(workspaceId)}/invite-link`
          );
          if (!mountedRef.current) return;
          setInviteLink(res?.link || null);
          setInviteLinkNotice(isReset ? 'Invite link reset' : 'Invite link created');
        } catch (err) {
          if (!mountedRef.current) return;
          setInviteLinkError(err?.message || 'Unable to update invite link.');
        } finally {
          if (mountedRef.current) {
            setInviteLinkBusy(false);
          }
        }
      };

      if (isReset) {
        Alert.alert(
          'Reset invite link',
          'Resetting replaces the current link. Anyone with the old link will no longer be able to join.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Reset', style: 'destructive', onPress: execute },
          ]
        );
      } else {
        execute();
      }
    },
    [apiClient, canManage, inviteLinkBusy, workspaceId]
  );

  const handleRevokeInviteLink = useCallback(() => {
    if (!canManage || !workspaceId || inviteLinkBusy) return;

    Alert.alert(
      'Revoke invite link',
      'Revoking disables the reusable invite link. You can create a new one later.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            setInviteLinkBusy(true);
            setInviteLinkError(null);
            setInviteLinkNotice(null);
            try {
              await apiClient.delete(
                `/workspaces/${encodeURIComponent(workspaceId)}/invite-link`
              );
              if (!mountedRef.current) return;
              setInviteLink(null);
              setInviteLinkNotice('Invite link revoked');
            } catch (err) {
              if (!mountedRef.current) return;
              setInviteLinkError(err?.message || 'Unable to revoke invite link.');
            } finally {
              if (mountedRef.current) {
                setInviteLinkBusy(false);
              }
            }
          },
        },
      ]
    );
  }, [apiClient, canManage, inviteLinkBusy, workspaceId]);

  const canModifyMember = useCallback(
    (member) => {
      if (!canManage) return false;
      if (member.role === 'owner') return false;
      if (currentRole === 'admin' && member.role === 'admin') return false;
      const memberUserId = idOf(member.user);
      if (memberUserId && String(memberUserId) === String(currentUserId)) return false;
      return true;
    },
    [canManage, currentRole, currentUserId]
  );

  const handleChangeRole = useCallback(
    async (member, nextRole) => {
      const membershipId = idOf(member);
      if (!membershipId || !nextRole || nextRole === member.role || busyMemberId) return;

      setBusyMemberId(membershipId);
      setMemberActionError(null);

      try {
        const res = await apiClient.patch(
          `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(membershipId)}`,
          { role: nextRole }
        );
        if (!mountedRef.current) return;
        const updatedMember = res?.member;
        setMembers((prev) =>
          prev.map((item) =>
            String(idOf(item)) === String(membershipId)
              ? { ...item, role: updatedMember?.role || nextRole }
              : item
          )
        );
        retry('members');
      } catch (err) {
        if (!mountedRef.current) return;
        setMemberActionError(err?.message || 'Unable to update member role.');
      } finally {
        if (mountedRef.current) {
          setBusyMemberId(null);
        }
      }
    },
    [apiClient, busyMemberId, retry, workspaceId]
  );

  const handleRemoveMember = useCallback(
    (member) => {
      const membershipId = idOf(member);
      if (!membershipId || busyMemberId) return;
      const label = member.user?.name || member.user?.email || 'this member';

      Alert.alert(
        'Remove member',
        `Remove ${label} from ${workspaceData?.name || 'this workspace'}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              setBusyMemberId(membershipId);
              setMemberActionError(null);
              try {
                await apiClient.delete(
                  `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(membershipId)}`
                );
                if (!mountedRef.current) return;
                setMembers((prev) =>
                  prev.filter((item) => String(idOf(item)) !== String(membershipId))
                );
                retry('members');
              } catch (err) {
                if (!mountedRef.current) return;
                setMemberActionError(err?.message || 'Unable to remove member.');
              } finally {
                if (mountedRef.current) {
                  setBusyMemberId(null);
                }
              }
            },
          },
        ]
      );
    },
    [apiClient, busyMemberId, retry, workspaceData?.name, workspaceId]
  );

  const handleResendInvitation = useCallback(
    async (invite) => {
      const membershipId = idOf(invite);
      if (!membershipId || busyMemberId) return;

      setBusyMemberId(membershipId);
      setMemberActionError(null);
      try {
        const res = await apiClient.post(
          `/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(membershipId)}/resend`
        );
        if (!mountedRef.current) return;
        if (res?.invitationToken) {
          setLastInviteToken(res.invitationToken);
          setInviteSuccess(`Invitation refreshed for ${invite.user?.email || 'member'}.`);
        }
      } catch (err) {
        if (!mountedRef.current) return;
        setMemberActionError(err?.message || 'Unable to resend invitation.');
      } finally {
        if (mountedRef.current) {
          setBusyMemberId(null);
        }
      }
    },
    [apiClient, busyMemberId, workspaceId]
  );

  const handleRevokeInvitation = useCallback(
    (invite) => {
      const invitationId = idOf(invite);
      if (!invitationId || busyMemberId) return;
      const email = invite.user?.email || 'this invitation';

      Alert.alert('Revoke invitation', `Revoke the pending invitation for ${email}?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            setBusyMemberId(invitationId);
            setMemberActionError(null);
            try {
              await apiClient.delete(
                `/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}`
              );
              if (!mountedRef.current) return;
              setMembers((prev) =>
                prev.filter((item) => String(idOf(item)) !== String(invitationId))
              );
              retry('members');
            } catch (err) {
              if (!mountedRef.current) return;
              setMemberActionError(err?.message || 'Unable to revoke invitation.');
            } finally {
              if (mountedRef.current) {
                setBusyMemberId(null);
              }
            }
          },
        },
      ]);
    },
    [apiClient, busyMemberId, retry, workspaceId]
  );

  const inviteLinkUrl = inviteLink?.token ? buildInviteUrl(inviteLink.token) : '';
  const lastInviteUrl = lastInviteToken ? buildInviteUrl(lastInviteToken) : '';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <RetroDots maskTop />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}
        >
          <ArrowLeft size={16} color={colors.textPrimary} strokeWidth={1.75} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Workspace settings
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      {!workspaceId ? (
        <View style={styles.emptyState}>
          <Text style={styles.mutedText}>Select a workspace to manage its settings.</Text>
        </View>
      ) : loading ? (
        <View style={styles.emptyState}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchAll({ isRefresh: true })}
                tintColor={colors.accent}
              />
            }
          >
            {loadError ? (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                <Text style={styles.errorText}>{loadError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => fetchAll()}
                  style={styles.secondaryButtonSmall}
                >
                  <Text style={styles.secondaryButtonText}>Retry</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Workspace details */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Details</Text>
              <View style={styles.card}>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Name</Text>
                  <TextInput
                    value={nameInput}
                    onChangeText={(text) => {
                      setNameInput(text);
                      setDetailsSaved(false);
                      if (detailsError) setDetailsError(null);
                    }}
                    editable={canManage && !savingDetails}
                    placeholder="Workspace name"
                    placeholderTextColor={colors.textMuted}
                    maxLength={80}
                    accessibilityLabel="Workspace name"
                    style={[styles.input, !canManage && styles.inputReadOnly]}
                  />
                </View>

                <View style={styles.divider} />

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>URL slug</Text>
                  <TextInput
                    value={slugInput}
                    onChangeText={(text) => {
                      setSlugInput(text.toLowerCase());
                      setDetailsSaved(false);
                      if (detailsError) setDetailsError(null);
                    }}
                    editable={canManage && !savingDetails}
                    placeholder="workspace-slug"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="Workspace URL slug"
                    style={[styles.input, numericText, !canManage && styles.inputReadOnly]}
                  />
                </View>

                {canManage ? (
                  <>
                    <View style={styles.divider} />
                    <View style={styles.formFooter}>
                      <View style={styles.formStatus}>
                        {detailsError ? (
                          <Text style={styles.errorTextInline}>{detailsError}</Text>
                        ) : detailsSaved ? (
                          <Text style={styles.successText}>Changes saved.</Text>
                        ) : null}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={savingDetails || !hasDetailsChanges}
                        onPress={handleSaveDetails}
                        style={({ pressed }) => [
                          styles.primaryButton,
                          (savingDetails || !hasDetailsChanges) && styles.buttonDisabled,
                          pressed && !savingDetails && hasDetailsChanges && styles.buttonPressed,
                        ]}
                      >
                        {savingDetails ? (
                          <ActivityIndicator size="small" color={colors.onAccent} />
                        ) : (
                          <Text style={styles.primaryButtonText}>Save changes</Text>
                        )}
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    <View style={styles.divider} />
                    <View style={styles.fieldGroup}>
                      <Text style={styles.mutedText}>
                        Only workspace owners and admins can edit workspace details or invite members.
                      </Text>
                    </View>
                  </>
                )}
              </View>
            </View>

            {/* Reusable invite link */}
            {canManage ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Invite link</Text>
                <View style={styles.card}>
                  <View style={styles.fieldGroup}>
                    <View style={styles.labelRow}>
                      <View style={styles.inlineIconRow}>
                        <Link2 size={14} color={colors.textSecondary} strokeWidth={1.75} />
                        <Text style={styles.fieldLabel}>Reusable link</Text>
                      </View>
                      {inviteLinkLoading ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : null}
                    </View>
                    <Text style={styles.helperText}>
                      Anyone who opens this link and signs in joins this workspace as a member.
                    </Text>

                    {inviteLink ? (
                      <View style={styles.linkBox}>
                        <Text selectable style={[styles.linkText, numericText]}>
                          {inviteLinkUrl}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.mutedText}>No active invite link.</Text>
                    )}

                    {inviteLinkError ? (
                      <Text style={styles.errorTextInline}>{inviteLinkError}</Text>
                    ) : inviteLinkNotice ? (
                      <Text style={styles.successText}>{inviteLinkNotice}</Text>
                    ) : null}

                    <View style={styles.buttonRow}>
                      {inviteLink ? (
                        <>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Copy invite link"
                            disabled={inviteLinkBusy}
                            onPress={() => handleShareUrl(inviteLinkUrl, setInviteLinkNotice)}
                            style={({ pressed }) => [
                              styles.primaryButtonSmall,
                              inviteLinkBusy && styles.buttonDisabled,
                              pressed && styles.buttonPressed,
                            ]}
                          >
                            <Copy size={14} color={colors.onAccent} strokeWidth={1.75} />
                            <Text style={styles.primaryButtonSmallText}>Share link</Text>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Reset invite link"
                            disabled={inviteLinkBusy}
                            onPress={() => handleCreateOrResetInviteLink(true)}
                            style={({ pressed }) => [
                              styles.secondaryButtonSmall,
                              inviteLinkBusy && styles.buttonDisabled,
                              pressed && styles.buttonPressed,
                            ]}
                          >
                            <RefreshCw size={14} color={colors.textPrimary} strokeWidth={1.75} />
                            <Text style={styles.secondaryButtonText}>Reset</Text>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Revoke invite link"
                            disabled={inviteLinkBusy}
                            onPress={handleRevokeInviteLink}
                            style={({ pressed }) => [
                              styles.dangerButtonSmall,
                              inviteLinkBusy && styles.buttonDisabled,
                              pressed && styles.buttonPressed,
                            ]}
                          >
                            <Trash2 size={14} color={colors.danger} strokeWidth={1.75} />
                            <Text style={styles.dangerButtonText}>Revoke</Text>
                          </Pressable>
                        </>
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          disabled={inviteLinkBusy || inviteLinkLoading}
                          onPress={() => handleCreateOrResetInviteLink(false)}
                          style={({ pressed }) => [
                            styles.primaryButtonSmall,
                            (inviteLinkBusy || inviteLinkLoading) && styles.buttonDisabled,
                            pressed && styles.buttonPressed,
                          ]}
                        >
                          {inviteLinkBusy ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                          ) : (
                            <Text style={styles.primaryButtonSmallText}>Create invite link</Text>
                          )}
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              </View>
            ) : null}

            {/* Invite member by email */}
            {canManage ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Invite member</Text>
                <View style={styles.card}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Email address</Text>
                    <TextInput
                      value={inviteEmail}
                      onChangeText={(text) => {
                        setInviteEmail(text);
                        if (inviteError) setInviteError(null);
                        if (inviteSuccess) setInviteSuccess(null);
                      }}
                      editable={!sendingInvite}
                      placeholder="teammate@company.com"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      accessibilityLabel="Invite email address"
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.divider} />

                  <Pressable
                    accessibilityRole="button"
                    disabled={sendingInvite}
                    onPress={() => setShowInviteRolePicker(true)}
                    style={({ pressed }) => [
                      styles.pickerRow,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <Text style={styles.fieldLabel}>Role</Text>
                    <View style={styles.pickerValueWrap}>
                      <Text style={styles.pickerValue}>{roleLabel(inviteRole)}</Text>
                      <ChevronDown size={14} color={colors.textMuted} strokeWidth={1.75} />
                    </View>
                  </Pressable>

                  <View style={styles.divider} />

                  <View style={styles.formFooter}>
                    <View style={styles.formStatus}>
                      {inviteError ? (
                        <Text style={styles.errorTextInline}>{inviteError}</Text>
                      ) : inviteSuccess ? (
                        <Text style={styles.successText}>{inviteSuccess}</Text>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      disabled={sendingInvite || !inviteEmail.trim()}
                      onPress={handleSendInvite}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        (sendingInvite || !inviteEmail.trim()) && styles.buttonDisabled,
                        pressed && !sendingInvite && inviteEmail.trim() && styles.buttonPressed,
                      ]}
                    >
                      {sendingInvite ? (
                        <ActivityIndicator size="small" color={colors.onAccent} />
                      ) : (
                        <View style={styles.inlineIconRow}>
                          <UserPlus size={14} color={colors.onAccent} strokeWidth={1.75} />
                          <Text style={styles.primaryButtonText}>Send invite</Text>
                        </View>
                      )}
                    </Pressable>
                  </View>

                  {lastInviteUrl ? (
                    <>
                      <View style={styles.divider} />
                      <View style={styles.fieldGroup}>
                        <Text style={styles.helperText}>
                          Share this invitation link with the recipient:
                        </Text>
                        <View style={styles.linkBox}>
                          <Text selectable style={[styles.linkText, numericText]}>
                            {lastInviteUrl}
                          </Text>
                        </View>
                        <View style={styles.buttonRow}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => handleShareUrl(lastInviteUrl)}
                            style={({ pressed }) => [
                              styles.secondaryButtonSmall,
                              pressed && styles.buttonPressed,
                            ]}
                          >
                            <Copy size={14} color={colors.textPrimary} strokeWidth={1.75} />
                            <Text style={styles.secondaryButtonText}>Share invite</Text>
                          </Pressable>
                        </View>
                      </View>
                    </>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Active members */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Members</Text>
                <Text style={[styles.countText, numericText]}>{activeMembers.length}</Text>
              </View>

              {memberActionError ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                  <Text style={styles.errorText}>{memberActionError}</Text>
                </View>
              ) : null}

              <View style={styles.card}>
                {membersError ? (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.errorTextInline}>{membersError}</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => fetchAll()}
                      style={styles.secondaryButtonSmall}
                    >
                      <Text style={styles.secondaryButtonText}>Retry</Text>
                    </Pressable>
                  </View>
                ) : activeMembers.length === 0 ? (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.mutedText}>No members found.</Text>
                  </View>
                ) : (
                  activeMembers.map((member, index) => {
                    const membershipId = idOf(member);
                    const memberName = member.user?.name || member.user?.email || 'Member';
                    const memberEmail = member.user?.email || '';
                    const isSelf =
                      currentUserId && String(idOf(member.user)) === String(currentUserId);
                    const editable = canModifyMember(member);
                    const isBusy = busyMemberId === membershipId;
                    const isLast = index === activeMembers.length - 1;

                    return (
                      <View
                        key={String(membershipId || index)}
                        style={[styles.memberRow, !isLast && styles.rowDivider]}
                      >
                        <View style={styles.monogram}>
                          <Text style={[styles.monogramText, numericText]}>
                            {initialsOf(memberName)}
                          </Text>
                        </View>
                        <View style={styles.memberInfo}>
                          <Text style={styles.memberName} numberOfLines={1}>
                            {isSelf ? `${memberName} (you)` : memberName}
                          </Text>
                          {memberEmail ? (
                            <Text style={styles.memberEmail} numberOfLines={1}>
                              {memberEmail}
                            </Text>
                          ) : null}
                        </View>

                        <View style={styles.memberActions}>
                          {editable ? (
                            <>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Change role for ${memberName}`}
                                disabled={isBusy}
                                onPress={() => setRolePickerMember(member)}
                                style={({ pressed }) => [
                                  styles.roleButton,
                                  isBusy && styles.buttonDisabled,
                                  pressed && styles.buttonPressed,
                                ]}
                              >
                                <Text style={styles.roleButtonText}>
                                  {roleLabel(member.role)}
                                </Text>
                                <ChevronDown
                                  size={12}
                                  color={colors.textMuted}
                                  strokeWidth={1.75}
                                />
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Remove ${memberName}`}
                                disabled={isBusy}
                                onPress={() => handleRemoveMember(member)}
                                style={({ pressed }) => [
                                  styles.iconActionButton,
                                  isBusy && styles.buttonDisabled,
                                  pressed && styles.rowPressed,
                                ]}
                              >
                                {isBusy ? (
                                  <ActivityIndicator size="small" color={colors.danger} />
                                ) : (
                                  <Trash2 size={15} color={colors.danger} strokeWidth={1.75} />
                                )}
                              </Pressable>
                            </>
                          ) : (
                            <View style={styles.roleBadge}>
                              <Text style={styles.roleBadgeText}>{roleLabel(member.role)}</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            {/* Pending invitations */}
            {pendingInvites.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Pending invitations</Text>
                  <Text style={[styles.countText, numericText]}>{pendingInvites.length}</Text>
                </View>

                <View style={styles.card}>
                  {pendingInvites.map((invite, index) => {
                    const invitationId = idOf(invite);
                    const email = invite.user?.email || 'Invitation';
                    const isBusy = busyMemberId === invitationId;
                    const isLast = index === pendingInvites.length - 1;

                    return (
                      <View
                        key={String(invitationId || index)}
                        style={[styles.memberRow, !isLast && styles.rowDivider]}
                      >
                        <View style={styles.monogram}>
                          <Mail size={14} color={colors.textMuted} strokeWidth={1.75} />
                        </View>
                        <View style={styles.memberInfo}>
                          <Text style={styles.memberName} numberOfLines={1}>
                            {email}
                          </Text>
                          <Text style={styles.memberEmail}>
                            {`${roleLabel(invite.role)} · Pending`}
                          </Text>
                        </View>
                        {canManage ? (
                          <View style={styles.memberActions}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Resend invitation to ${email}`}
                              disabled={isBusy}
                              onPress={() => handleResendInvitation(invite)}
                              style={({ pressed }) => [
                                styles.iconActionButton,
                                isBusy && styles.buttonDisabled,
                                pressed && styles.rowPressed,
                              ]}
                            >
                              {isBusy ? (
                                <ActivityIndicator size="small" color={colors.textSecondary} />
                              ) : (
                                <RefreshCw
                                  size={14}
                                  color={colors.textSecondary}
                                  strokeWidth={1.75}
                                />
                              )}
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Revoke invitation to ${email}`}
                              disabled={isBusy}
                              onPress={() => handleRevokeInvitation(invite)}
                              style={({ pressed }) => [
                                styles.iconActionButton,
                                isBusy && styles.buttonDisabled,
                                pressed && styles.rowPressed,
                              ]}
                            >
                              <Trash2 size={15} color={colors.danger} strokeWidth={1.75} />
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <PickerSheet
        visible={showInviteRolePicker}
        title="Invitation role"
        options={ROLE_OPTIONS}
        value={inviteRole}
        onCommit={(nextRole) => {
          setShowInviteRolePicker(false);
          if (nextRole) setInviteRole(nextRole);
        }}
        onClose={() => setShowInviteRolePicker(false)}
      />

      <PickerSheet
        visible={Boolean(rolePickerMember)}
        title="Member role"
        options={ROLE_OPTIONS}
        value={rolePickerMember?.role || 'member'}
        onCommit={(nextRole) => {
          const target = rolePickerMember;
          setRolePickerMember(null);
          if (target && nextRole) {
            handleChangeRole(target, nextRole);
          }
        }}
        onClose={() => setRolePickerMember(null)}
      />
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
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : isSky ? 14 : radii.md;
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
      fontSize: isRetro ? 18 : isSky ? 18 : 15,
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
    emptyState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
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
    },
    sectionTitle: {
      fontSize: isRetro ? 16 : isSky ? 14 : 13,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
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
    fieldGroup: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    inlineIconRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    input: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: inputRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: fonts.body,
    },
    inputReadOnly: {
      opacity: 0.7,
    },
    helperText: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    mutedText: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
    },
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    rowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    pickerRow: {
      minHeight: minTouchTarget + 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    pickerValueWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    pickerValue: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    formFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    formStatus: {
      flex: 1,
    },
    successText: {
      fontSize: 12,
      fontFamily: fonts.body,
      color: colors.success,
    },
    errorTextInline: {
      fontSize: 12,
      fontFamily: fonts.body,
      color: colors.danger,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      borderWidth: outlineBorderWidth,
      borderColor: colors.danger,
      backgroundColor: colors.surface,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.danger,
    },
    linkBox: {
      padding: spacing.md,
      borderRadius: inputRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    linkText: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.textPrimary,
    },
    buttonRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    primaryButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: buttonRadius,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
      backgroundColor: accentBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: {
      fontSize: 14,
      fontWeight: isRetro ? (fonts.heading ? '400' : '600') : fonts.semibold ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    primaryButtonSmall: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: buttonRadius,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
      backgroundColor: accentBg,
    },
    primaryButtonSmallText: {
      fontSize: 13,
      fontWeight: isRetro ? (fonts.heading ? '400' : '600') : fonts.semibold ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    secondaryButtonSmall: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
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
    dangerButtonSmall: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: buttonRadius,
      borderWidth: outlineBorderWidth,
      borderRightWidth: outlineBorderRightWidth,
      borderBottomWidth: outlineBorderBottomWidth,
      borderColor: colors.danger,
      backgroundColor: colors.surface,
    },
    dangerButtonText: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.danger,
    },
    memberRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.md,
    },
    monogram: {
      width: 28,
      height: 28,
      borderRadius: isRetro ? 4 : isComic ? 6 : radii.md,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monogramText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    memberInfo: {
      flex: 1,
      gap: 2,
    },
    memberName: {
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    memberEmail: {
      fontSize: 12,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    memberActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    roleButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      borderRadius: buttonRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    roleButtonText: {
      fontSize: 12,
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    roleBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: buttonRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    roleBadgeText: {
      fontSize: 12,
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    iconActionButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isRetro ? 4 : radii.md,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    buttonPressed: {
      opacity: 0.85,
    },
  });
}
