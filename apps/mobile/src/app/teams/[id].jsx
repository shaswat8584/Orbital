import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { PickerSheet } from '../../components/PickerSheet.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { idOf, isWorkspaceAdmin } from '../../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../../lib/theme.js';

const STATUS_CATEGORIES = [
  { value: 'backlog', label: 'Backlog', color: '#6E7681' },
  { value: 'unstarted', label: 'Unstarted', color: '#E3B341' },
  { value: 'started', label: 'Started', color: '#F0883E' },
  { value: 'completed', label: 'Completed', color: '#3FB950' },
  { value: 'canceled', label: 'Canceled', color: '#8B949E' },
];

const CATEGORY_META = STATUS_CATEGORIES.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

function normalizeStatuses(list) {
  if (!Array.isArray(list)) return [];
  return [...list]
    .sort((a, b) => Number(a?.position ?? 0) - Number(b?.position ?? 0))
    .map((item, idx) => ({
      localKey: idOf(item) || `new-${idx}-${item?.name || 'status'}`,
      id: idOf(item) || undefined,
      name: String(item?.name || ''),
      category: CATEGORY_META[item?.category] ? item.category : 'unstarted',
      position: idx,
    }));
}

function statusesEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      (a[i].id || null) !== (b[i].id || null) ||
      a[i].name.trim() !== b[i].name.trim() ||
      a[i].category !== b[i].category
    ) {
      return false;
    }
  }
  return true;
}

export default function TeamDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const teamId = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : '';

  const { apiClient } = useAuth();
  const { workspace, retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [team, setTeam] = useState(null);
  const [userRole, setUserRole] = useState(null);

  // Team details form
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState(null);
  const [detailsNotice, setDetailsNotice] = useState(null);

  // Statuses editor state
  const [serverStatuses, setServerStatuses] = useState([]);
  const [draftStatuses, setDraftStatuses] = useState([]);
  const [savingStatuses, setSavingStatuses] = useState(false);
  const [statusesError, setStatusesError] = useState(null);
  const [statusesNotice, setStatusesNotice] = useState(null);

  // Add/Edit status modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null); // null => adding new
  const [statusNameInput, setStatusNameInput] = useState('');
  const [statusCategoryInput, setStatusCategoryInput] = useState('started');
  const [statusModalError, setStatusModalError] = useState(null);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);

  // Delete team state
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const localCounterRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyTeamData = useCallback((nextTeam, nextRole) => {
    setTeam(nextTeam);
    if (nextRole !== undefined) setUserRole(nextRole);
    setNameInput(nextTeam?.name || '');
    setDescInput(nextTeam?.description || '');
    const normalized = normalizeStatuses(nextTeam?.statuses);
    setServerStatuses(normalized);
    setDraftStatuses(normalized);
  }, []);

  const loadTeam = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!teamId) {
        setLoadError('Team ID is missing.');
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);

      try {
        const res = await apiClient.get(`/teams/${encodeURIComponent(teamId)}`);
        if (!mountedRef.current) return;
        const loadedTeam = res?.team || res;
        applyTeamData(loadedTeam, res?.userRole ?? null);
      } catch (err) {
        if (!mountedRef.current) return;
        setLoadError(err?.message || 'Unable to load team details.');
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiClient, applyTeamData, teamId]
  );

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const canManage = useMemo(() => {
    if (userRole === 'lead' || userRole === 'admin') return true;
    return isWorkspaceAdmin(workspace);
  }, [userRole, workspace]);

  const detailsDirty = useMemo(() => {
    if (!team) return false;
    return (
      nameInput.trim() !== String(team.name || '').trim() ||
      descInput.trim() !== String(team.description || '').trim()
    );
  }, [descInput, nameInput, team]);

  const statusesDirty = useMemo(
    () => !statusesEqual(serverStatuses, draftStatuses),
    [draftStatuses, serverStatuses]
  );

  const handleSaveDetails = useCallback(async () => {
    if (!teamId || savingDetails || !canManage) return;
    const trimmedName = nameInput.trim();
    const trimmedDesc = descInput.trim();

    if (trimmedName.length < 2) {
      setDetailsError('Team name must be at least 2 characters.');
      return;
    }
    if (trimmedName.length > 80) {
      setDetailsError('Team name must be 80 characters or fewer.');
      return;
    }
    if (trimmedDesc.length > 500) {
      setDetailsError('Description must be 500 characters or fewer.');
      return;
    }

    setSavingDetails(true);
    setDetailsError(null);
    setDetailsNotice(null);

    try {
      const res = await apiClient.patch(`/teams/${encodeURIComponent(teamId)}`, {
        name: trimmedName,
        description: trimmedDesc,
      });
      if (!mountedRef.current) return;
      const updatedTeam = res?.team || res;
      setTeam((prev) => ({
        ...prev,
        ...updatedTeam,
        memberCount: updatedTeam?.memberCount ?? prev?.memberCount ?? 0,
      }));
      setNameInput(updatedTeam?.name ?? trimmedName);
      setDescInput(updatedTeam?.description ?? trimmedDesc);
      setDetailsNotice('Changes saved.');
      retry('teams');
    } catch (err) {
      if (!mountedRef.current) return;
      setDetailsError(err?.message || 'Unable to save team changes.');
    } finally {
      if (mountedRef.current) setSavingDetails(false);
    }
  }, [apiClient, canManage, descInput, nameInput, retry, savingDetails, teamId]);

  const openAddStatus = useCallback(() => {
    setEditingIndex(null);
    setStatusNameInput('');
    setStatusCategoryInput('started');
    setStatusModalError(null);
    setStatusModalOpen(true);
  }, []);

  const openEditStatus = useCallback(
    (index) => {
      const item = draftStatuses[index];
      if (!item) return;
      setEditingIndex(index);
      setStatusNameInput(item.name);
      setStatusCategoryInput(item.category);
      setStatusModalError(null);
      setStatusModalOpen(true);
    },
    [draftStatuses]
  );

  const handleSaveStatusModal = useCallback(() => {
    const trimmed = statusNameInput.trim();
    if (!trimmed) {
      setStatusModalError('Status name is required.');
      return;
    }
    if (trimmed.length > 50) {
      setStatusModalError('Status name must be 50 characters or fewer.');
      return;
    }

    const duplicate = draftStatuses.some(
      (item, idx) =>
        idx !== editingIndex && item.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setStatusModalError('Choose a different name for each workflow status.');
      return;
    }

    if (editingIndex !== null) {
      const current = draftStatuses[editingIndex];
      const next = draftStatuses.map((item, idx) =>
        idx === editingIndex
          ? { ...item, name: trimmed, category: statusCategoryInput }
          : item
      );
      if (current && current.category !== statusCategoryInput) {
        const remainingInOldCategory = next.some((item) => item.category === current.category);
        if (!remainingInOldCategory) {
          const oldLabel = CATEGORY_META[current.category]?.label || current.category;
          setStatusModalError(`Keep at least one status in the ${oldLabel} category.`);
          return;
        }
      }
      setDraftStatuses(next.map((item, idx) => ({ ...item, position: idx })));
    } else {
      localCounterRef.current += 1;
      const newStatus = {
        localKey: `draft-${Date.now()}-${localCounterRef.current}`,
        id: undefined,
        name: trimmed,
        category: statusCategoryInput,
        position: draftStatuses.length,
      };
      setDraftStatuses([...draftStatuses, newStatus]);
    }

    setStatusesError(null);
    setStatusesNotice(null);
    setStatusModalOpen(false);
  }, [draftStatuses, editingIndex, statusCategoryInput, statusNameInput]);

  const handleMoveStatus = useCallback((index, direction) => {
    setDraftStatuses((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next.map((item, idx) => ({ ...item, position: idx }));
    });
    setStatusesError(null);
    setStatusesNotice(null);
  }, []);

  const handleRemoveStatus = useCallback(
    (index) => {
      const item = draftStatuses[index];
      if (!item) return;
      const remaining = draftStatuses.filter((_, idx) => idx !== index);
      if (remaining.length === 0) {
        setStatusesError('A team must have at least one workflow status.');
        return;
      }
      const categoryCount = remaining.filter((s) => s.category === item.category).length;
      if (categoryCount === 0) {
        const catLabel = CATEGORY_META[item.category]?.label || item.category;
        setStatusesError(`Keep at least one status in the ${catLabel} category.`);
        return;
      }
      setDraftStatuses(remaining.map((s, idx) => ({ ...s, position: idx })));
      setStatusesError(null);
      setStatusesNotice(null);
    },
    [draftStatuses]
  );

  const handleResetStatuses = useCallback(() => {
    setDraftStatuses(serverStatuses);
    setStatusesError(null);
    setStatusesNotice(null);
  }, [serverStatuses]);

  const handleSaveStatuses = useCallback(async () => {
    if (!teamId || savingStatuses || !canManage) return;

    const missingCategories = STATUS_CATEGORIES.filter(
      (cat) => !draftStatuses.some((s) => s.category === cat.value)
    );
    if (missingCategories.length > 0) {
      setStatusesError(
        `Statuses must cover all standard categories: ${missingCategories
          .map((c) => c.label)
          .join(', ')}.`
      );
      return;
    }

    setSavingStatuses(true);
    setStatusesError(null);
    setStatusesNotice(null);

    try {
      const payload = draftStatuses.map((item, idx) => ({
        ...(item.id ? { id: item.id } : {}),
        name: item.name.trim(),
        category: item.category,
        position: idx,
      }));
      const res = await apiClient.patch(`/teams/${encodeURIComponent(teamId)}/statuses`, {
        statuses: payload,
      });
      if (!mountedRef.current) return;
      const updatedTeam = res?.team || res;
      const normalized = normalizeStatuses(updatedTeam?.statuses);
      setTeam((prev) => ({
        ...prev,
        ...updatedTeam,
        memberCount: updatedTeam?.memberCount ?? prev?.memberCount ?? 0,
      }));
      setServerStatuses(normalized);
      setDraftStatuses(normalized);
      setStatusesNotice('Workflow statuses saved.');
      retry('teams');
    } catch (err) {
      if (!mountedRef.current) return;
      setStatusesError(err?.message || 'Unable to save workflow statuses.');
    } finally {
      if (mountedRef.current) setSavingStatuses(false);
    }
  }, [apiClient, canManage, draftStatuses, retry, savingStatuses, teamId]);

  const executeDeleteTeam = useCallback(async () => {
    if (!teamId || deleting) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await apiClient.delete(`/teams/${encodeURIComponent(teamId)}`);
      retry('teams');
      router.replace('/teams');
    } catch (err) {
      if (!mountedRef.current) return;
      setDeleteError(err?.message || 'Unable to delete team.');
      setDeleting(false);
    }
  }, [apiClient, deleting, retry, router, teamId]);

  const confirmDeleteTeam = useCallback(() => {
    if (!team || deleting) return;
    Alert.alert(
      'Delete team',
      `Delete "${team.name}" (${team.key})? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete team', style: 'destructive', onPress: executeDeleteTeam },
      ]
    );
  }, [deleting, executeDeleteTeam, team]);

  const selectedCategoryMeta = CATEGORY_META[statusCategoryInput] || STATUS_CATEGORIES[1];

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
              {team?.name || 'Team details'}
            </Text>
            {team?.key ? (
              <Text style={styles.headerKey} numberOfLines={1}>
                {team.key}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTeam({ isRefresh: true })}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.loadingText}>Loading team</Text>
          </View>
        ) : loadError ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
            <Text style={styles.errorText}>{loadError}</Text>
            <Pressable
              onPress={() => loadTeam()}
              accessibilityRole="button"
              accessibilityLabel="Retry"
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : !team ? null : (
          <>
            {!canManage ? (
              <View style={styles.infoBanner}>
                <AlertCircle size={16} color={colors.textSecondary} strokeWidth={1.75} />
                <Text style={styles.infoText}>
                  Only team leads and workspace admins can edit team settings or workflow statuses.
                </Text>
              </View>
            ) : null}

            {/* Team Details Card */}
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Team details</Text>
                <View style={styles.keyBadge}>
                  <Text style={styles.keyBadgeText}>{team.key}</Text>
                </View>
              </View>

              {detailsNotice ? (
                <View style={styles.noticeBanner}>
                  <Check size={16} color={colors.success} strokeWidth={2} />
                  <Text style={styles.noticeText}>{detailsNotice}</Text>
                </View>
              ) : null}

              {detailsError ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                  <Text style={styles.errorText}>{detailsError}</Text>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Team key</Text>
                <View style={styles.readOnlyField}>
                  <Text style={styles.readOnlyKey}>{team.key}</Text>
                  <Text style={styles.readOnlyHint}>Cannot be changed</Text>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Team name</Text>
                <TextInput
                  value={nameInput}
                  onChangeText={(text) => {
                    setNameInput(text);
                    if (detailsError) setDetailsError(null);
                    if (detailsNotice) setDetailsNotice(null);
                  }}
                  placeholder="Team name"
                  placeholderTextColor={colors.textMuted}
                  maxLength={80}
                  editable={canManage && !savingDetails}
                  style={[styles.input, !canManage && styles.inputReadOnly]}
                  accessibilityLabel="Team name"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Description</Text>
                <TextInput
                  value={descInput}
                  onChangeText={(text) => {
                    setDescInput(text);
                    if (detailsError) setDetailsError(null);
                    if (detailsNotice) setDetailsNotice(null);
                  }}
                  placeholder="Optional scope or ownership details"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  textAlignVertical="top"
                  maxLength={500}
                  editable={canManage && !savingDetails}
                  style={[styles.textArea, !canManage && styles.inputReadOnly]}
                  accessibilityLabel="Description"
                />
              </View>

              {team.memberCount !== undefined ? (
                <Text style={styles.metaText}>
                  Members: <Text style={styles.metaNumber}>{Number(team.memberCount)}</Text>
                </Text>
              ) : null}

              {canManage ? (
                <View style={styles.cardFooter}>
                  <TouchableOpacity
                    onPress={handleSaveDetails}
                    disabled={savingDetails || !detailsDirty}
                    style={[
                      styles.primaryButton,
                      (savingDetails || !detailsDirty) && styles.buttonDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Save changes"
                  >
                    {savingDetails ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Save changes</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            {/* Workflow Statuses Card */}
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>Workflow statuses</Text>
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>{draftStatuses.length}</Text>
                  </View>
                </View>

                {canManage ? (
                  <Pressable
                    onPress={openAddStatus}
                    accessibilityRole="button"
                    accessibilityLabel="Add status"
                    style={({ pressed }) => [
                      styles.inlineActionButton,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <Plus size={14} color={colors.textPrimary} strokeWidth={2} />
                    <Text style={styles.inlineActionText}>Add status</Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={styles.helperText}>
                Keep at least one status in each standard category: Backlog, Unstarted, Started, Completed, and Canceled.
              </Text>

              {statusesNotice ? (
                <View style={styles.noticeBanner}>
                  <Check size={16} color={colors.success} strokeWidth={2} />
                  <Text style={styles.noticeText}>{statusesNotice}</Text>
                </View>
              ) : null}

              {statusesError ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                  <Text style={styles.errorText}>{statusesError}</Text>
                </View>
              ) : null}

              <View style={styles.statusList}>
                {draftStatuses.map((status, index) => {
                  const meta = CATEGORY_META[status.category] || STATUS_CATEGORIES[1];
                  const isFirst = index === 0;
                  const isLast = index === draftStatuses.length - 1;

                  return (
                    <View
                      key={status.localKey}
                      style={[
                        styles.statusRow,
                        !isLast && styles.statusRowDivider,
                      ]}
                    >
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: meta.color },
                        ]}
                      />
                      <View style={styles.statusInfo}>
                        <Text style={styles.statusName} numberOfLines={1}>
                          {status.name}
                        </Text>
                        <Text style={styles.statusCategory} numberOfLines={1}>
                          {meta.label}
                        </Text>
                      </View>

                      {canManage ? (
                        <View style={styles.statusActions}>
                          <Pressable
                            onPress={() => handleMoveStatus(index, -1)}
                            disabled={isFirst || savingStatuses}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${status.name} up`}
                            style={({ pressed }) => [
                              styles.iconButton,
                              (isFirst || savingStatuses) && styles.buttonDisabled,
                              pressed && !isFirst && styles.cardPressed,
                            ]}
                          >
                            <ArrowUp size={16} color={colors.textSecondary} strokeWidth={1.75} />
                          </Pressable>
                          <Pressable
                            onPress={() => handleMoveStatus(index, 1)}
                            disabled={isLast || savingStatuses}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${status.name} down`}
                            style={({ pressed }) => [
                              styles.iconButton,
                              (isLast || savingStatuses) && styles.buttonDisabled,
                              pressed && !isLast && styles.cardPressed,
                            ]}
                          >
                            <ArrowDown size={16} color={colors.textSecondary} strokeWidth={1.75} />
                          </Pressable>
                          <Pressable
                            onPress={() => openEditStatus(index)}
                            disabled={savingStatuses}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${status.name}`}
                            style={({ pressed }) => [
                              styles.iconButton,
                              savingStatuses && styles.buttonDisabled,
                              pressed && styles.cardPressed,
                            ]}
                          >
                            <Pencil size={15} color={colors.textSecondary} strokeWidth={1.75} />
                          </Pressable>
                          <Pressable
                            onPress={() => handleRemoveStatus(index)}
                            disabled={savingStatuses}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${status.name}`}
                            style={({ pressed }) => [
                              styles.iconButton,
                              savingStatuses && styles.buttonDisabled,
                              pressed && styles.cardPressed,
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

              {canManage && statusesDirty ? (
                <View style={styles.cardFooterRow}>
                  <TouchableOpacity
                    onPress={handleResetStatuses}
                    disabled={savingStatuses}
                    style={[styles.secondaryButton, savingStatuses && styles.buttonDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel="Reset statuses"
                  >
                    <Text style={styles.secondaryButtonText}>Reset</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleSaveStatuses}
                    disabled={savingStatuses}
                    style={[styles.primaryButton, savingStatuses && styles.buttonDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel="Save statuses"
                  >
                    {savingStatuses ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Save statuses</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            {/* Danger Zone Card */}
            {canManage ? (
              <View style={[styles.card, styles.dangerCard]}>
                <Text style={styles.dangerTitle}>Delete team</Text>
                <Text style={styles.helperText}>
                  Teams with open issues or projects cannot be deleted. At least one team must remain in the workspace.
                </Text>

                {deleteError ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                    <Text style={styles.errorText}>{deleteError}</Text>
                  </View>
                ) : null}

                <View style={styles.cardFooter}>
                  <TouchableOpacity
                    onPress={confirmDeleteTeam}
                    disabled={deleting}
                    style={[styles.dangerButton, deleting && styles.buttonDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel="Delete team"
                  >
                    {deleting ? (
                      <ActivityIndicator size="small" color={colors.danger} />
                    ) : (
                      <>
                        <Trash2 size={15} color={colors.danger} strokeWidth={1.75} />
                        <Text style={styles.dangerButtonText}>Delete team</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Status Modal */}
      <Modal
        visible={statusModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStatusModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setStatusModalOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close dialog"
          />

          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingIndex !== null ? 'Edit status' : 'Add status'}
              </Text>
              <Pressable
                onPress={() => setStatusModalOpen(false)}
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

            <View style={styles.modalBody}>
              {statusModalError ? (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
                  <Text style={styles.errorText}>{statusModalError}</Text>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Status name</Text>
                <TextInput
                  value={statusNameInput}
                  onChangeText={(text) => {
                    setStatusNameInput(text);
                    if (statusModalError) setStatusModalError(null);
                  }}
                  placeholder="In review"
                  placeholderTextColor={colors.textMuted}
                  maxLength={50}
                  style={styles.input}
                  accessibilityLabel="Status name"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Category</Text>
                <Pressable
                  onPress={() => setCategoryPickerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Category: ${selectedCategoryMeta.label}`}
                  style={({ pressed }) => [
                    styles.selectButton,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <View style={styles.selectValueRow}>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: selectedCategoryMeta.color },
                      ]}
                    />
                    <Text style={styles.selectValueText}>{selectedCategoryMeta.label}</Text>
                  </View>
                  <ChevronDown size={16} color={colors.textMuted} strokeWidth={1.75} />
                </Pressable>
              </View>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                onPress={() => setStatusModalOpen(false)}
                style={styles.secondaryButton}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveStatusModal}
                style={styles.primaryButton}
                accessibilityRole="button"
                accessibilityLabel={editingIndex !== null ? 'Update status' : 'Add status'}
              >
                <Text style={styles.primaryButtonText}>
                  {editingIndex !== null ? 'Update status' : 'Add status'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <PickerSheet
        visible={categoryPickerOpen}
        title="Status category"
        options={STATUS_CATEGORIES}
        value={statusCategoryInput}
        onCommit={(nextCategory) => {
          setCategoryPickerOpen(false);
          if (nextCategory) {
            setStatusCategoryInput(nextCategory);
            if (statusModalError) setStatusModalError(null);
          }
        }}
        onClose={() => setCategoryPickerOpen(false)}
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
      fontSize: isRetro ? 18 : isSky ? 18 : 16,
      lineHeight: 22,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
    },
    headerKey: {
      ...numericText,
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 16,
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
      gap: spacing.lg,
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
    card: {
      backgroundColor: colors.surface,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: cardBorderColor,
      padding: spacing.lg,
      gap: spacing.md,
    },
    dangerCard: {
      borderColor: cardBorderColor,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flex: 1,
      minWidth: 0,
    },
    sectionTitle: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    dangerTitle: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: colors.danger,
    },
    keyBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.md,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
    },
    keyBadgeText: {
      ...numericText,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    countBadge: {
      minWidth: 24,
      paddingHorizontal: spacing.xs,
      paddingVertical: 2,
      borderRadius: isSky ? 9999 : radii.sm,
      backgroundColor: colors.surfaceActive,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countBadgeText: {
      ...numericText,
      fontSize: 12,
      lineHeight: 16,
      color: colors.textPrimary,
    },
    inlineActionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: buttonRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.surfaceHover,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
    },
    inlineActionText: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    fieldGroup: {
      gap: spacing.xs,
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
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    readOnlyField: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: inputRadius,
      backgroundColor: colors.surfaceHover,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderColor: cardBorderColor,
    },
    readOnlyKey: {
      ...numericText,
      fontSize: 14,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    readOnlyHint: {
      fontSize: 12,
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
    inputReadOnly: {
      opacity: 0.7,
    },
    textArea: {
      minHeight: 88,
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
    metaText: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    metaNumber: {
      ...numericText,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    statusList: {
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      overflow: 'hidden',
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: minTouchTarget + spacing.xs,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
      paddingVertical: spacing.xs,
      gap: spacing.sm,
    },
    statusRowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    statusDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    statusInfo: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    statusName: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    statusCategory: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    statusActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    iconButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radii.md,
    },
    cardFooter: {
      alignItems: 'flex-end',
      paddingTop: spacing.xs,
    },
    cardFooterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      paddingTop: spacing.xs,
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
    dangerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: buttonRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: outlineBorderWidth,
      borderRightWidth: isRetro || isComic ? 4 : outlineBorderRightWidth,
      borderBottomWidth: isRetro || isComic ? 4 : outlineBorderBottomWidth,
      borderColor: colors.danger,
    },
    dangerButtonText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.danger,
    },
    infoBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      backgroundColor: colors.surface,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderColor: cardBorderColor,
    },
    infoText: {
      flex: 1,
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
    },
    noticeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: outlineBorderWidth,
      borderColor: colors.success,
    },
    noticeText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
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
    cardPressed: {
      backgroundColor: colors.surfaceHover,
    },
    buttonPressed: {
      opacity: 0.85,
    },
    buttonDisabled: {
      opacity: 0.45,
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
    selectButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: inputRadius,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
    },
    selectValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    selectValueText: {
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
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
  });
}
