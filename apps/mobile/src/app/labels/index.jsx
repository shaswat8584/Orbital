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
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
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

const COLOR_SWATCHES = [
  '#8B7CFF',
  '#58A6FF',
  '#3FB950',
  '#F0883E',
  '#F85149',
  '#D29922',
  '#BC8CFF',
  '#39C5CF',
  '#F778BA',
  '#8B949E',
];

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export default function LabelsScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const { workspaceId, teams, retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [labels, setLabels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [teamFilter, setTeamFilter] = useState('all'); // 'all' | 'workspace' | teamId

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(COLOR_SWATCHES[0]);
  const [newTeamId, setNewTeamId] = useState(null); // null = workspace-wide
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [teamPickerOpen, setTeamPickerOpen] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(COLOR_SWATCHES[0]);
  const [savingId, setSavingId] = useState(null);
  const [editError, setEditError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadLabels = useCallback(
    async ({ silent = false } = {}) => {
      if (!workspaceId) {
        setLabels([]);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        const list = await apiClient.get(
          `/workspaces/${encodeURIComponent(workspaceId)}/labels`
        );
        if (!mountedRef.current) return;
        setLabels(Array.isArray(list) ? list : []);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to load labels.');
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
    loadLabels();
  }, [loadLabels]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadLabels({ silent: true });
  }, [loadLabels]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/settings');
    }
  }, [router]);

  const teamLookup = useMemo(() => {
    const map = new Map();
    (Array.isArray(teams) ? teams : []).forEach((team) => {
      const id = idOf(team);
      if (id) map.set(String(id), team);
    });
    return map;
  }, [teams]);

  const teamOptions = useMemo(
    () =>
      (Array.isArray(teams) ? teams : []).map((team) => ({
        value: idOf(team),
        label: team.key ? `${team.key} · ${team.name}` : team.name || 'Team',
      })),
    [teams]
  );

  const selectedNewTeamLabel = useMemo(() => {
    if (!newTeamId) return 'Workspace-wide';
    const match = teamOptions.find((opt) => String(opt.value) === String(newTeamId));
    return match?.label || 'Workspace-wide';
  }, [newTeamId, teamOptions]);

  const filteredLabels = useMemo(() => {
    if (teamFilter === 'all') return labels;
    if (teamFilter === 'workspace') return labels.filter((l) => !l.teamId);
    return labels.filter((l) => String(l.teamId) === String(teamFilter));
  }, [labels, teamFilter]);

  const resetCreateForm = useCallback(() => {
    setNewName('');
    setNewColor(COLOR_SWATCHES[0]);
    setNewTeamId(null);
    setCreateError(null);
  }, []);

  const handleCreate = useCallback(async () => {
    if (creating || !workspaceId) return;
    const trimmedName = newName.trim();
    const trimmedColor = newColor.trim();
    if (!trimmedName) {
      setCreateError('Enter a label name.');
      return;
    }
    if (!HEX_COLOR_REGEX.test(trimmedColor)) {
      setCreateError('Enter a valid hex color such as #8B7CFF.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const payload = {
        name: trimmedName,
        color: trimmedColor,
      };
      if (newTeamId) payload.teamId = newTeamId;
      const res = await apiClient.post(
        `/workspaces/${encodeURIComponent(workspaceId)}/labels`,
        payload
      );
      if (!mountedRef.current) return;
      const created = res?.label ?? res;
      if (created && idOf(created)) {
        setLabels((prev) =>
          [...prev, created].sort((a, b) =>
            String(a.name || '').localeCompare(String(b.name || ''))
          )
        );
      } else {
        await loadLabels({ silent: true });
      }
      if (typeof retry === 'function') retry('labels');
      resetCreateForm();
      setShowCreate(false);
    } catch (err) {
      if (!mountedRef.current) return;
      setCreateError(err?.message || 'Unable to create label.');
    } finally {
      if (mountedRef.current) {
        setCreating(false);
      }
    }
  }, [
    apiClient,
    creating,
    loadLabels,
    newColor,
    newName,
    newTeamId,
    resetCreateForm,
    retry,
    workspaceId,
  ]);

  const startEdit = useCallback((label) => {
    setEditingId(idOf(label));
    setEditName(label?.name ?? '');
    setEditColor(label?.color || COLOR_SWATCHES[0]);
    setEditError(null);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingId(null);
    setEditError(null);
  }, []);

  const handleSaveEdit = useCallback(
    async (labelId) => {
      if (!labelId || savingId) return;
      const trimmedName = editName.trim();
      const trimmedColor = editColor.trim();
      if (!trimmedName) {
        setEditError('Enter a label name.');
        return;
      }
      if (!HEX_COLOR_REGEX.test(trimmedColor)) {
        setEditError('Enter a valid hex color such as #8B7CFF.');
        return;
      }

      setSavingId(labelId);
      setEditError(null);
      try {
        const res = await apiClient.patch(`/labels/${encodeURIComponent(labelId)}`, {
          name: trimmedName,
          color: trimmedColor,
        });
        if (!mountedRef.current) return;
        const updated = res?.label ?? res;
        if (updated && idOf(updated)) {
          setLabels((prev) =>
            prev
              .map((item) => (idOf(item) === labelId ? updated : item))
              .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
          );
        } else {
          await loadLabels({ silent: true });
        }
        if (typeof retry === 'function') retry('labels');
        setEditingId(null);
      } catch (err) {
        if (!mountedRef.current) return;
        setEditError(err?.message || 'Unable to update label.');
      } finally {
        if (mountedRef.current) {
          setSavingId(null);
        }
      }
    },
    [apiClient, editColor, editName, loadLabels, retry, savingId]
  );

  const performDelete = useCallback(
    async (labelId) => {
      if (!labelId || deletingId) return;
      setDeletingId(labelId);
      setError(null);
      try {
        await apiClient.delete(`/labels/${encodeURIComponent(labelId)}`);
        if (!mountedRef.current) return;
        setLabels((prev) => prev.filter((item) => idOf(item) !== labelId));
        if (editingId === labelId) setEditingId(null);
        if (typeof retry === 'function') retry('labels');
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to delete label.');
      } finally {
        if (mountedRef.current) {
          setDeletingId(null);
        }
      }
    },
    [apiClient, deletingId, editingId, retry]
  );

  const confirmDelete = useCallback(
    (label) => {
      const labelId = idOf(label);
      if (!labelId) return;
      Alert.alert(
        'Delete label',
        `Delete "${label.name}"? It will be removed from any issues using it.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => performDelete(labelId),
          },
        ]
      );
    },
    [performDelete]
  );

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
          Labels
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showCreate ? 'Close create form' : 'New label'}
          onPress={() => {
            setShowCreate((prev) => {
              if (prev) resetCreateForm();
              return !prev;
            });
          }}
          style={({ pressed }) => [styles.headerActionButton, pressed && styles.pressed]}
        >
          {showCreate ? (
            <X size={16} color={colors.onAccent} strokeWidth={2} />
          ) : (
            <Plus size={16} color={colors.onAccent} strokeWidth={2} />
          )}
          <Text style={styles.headerActionText}>{showCreate ? 'Close' : 'New'}</Text>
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
          {showCreate ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Create label</Text>
              </View>

              <View style={styles.formBody}>
                {createError ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={14} color={colors.danger} strokeWidth={1.75} />
                    <Text style={styles.errorText}>{createError}</Text>
                  </View>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Name</Text>
                  <TextInput
                    value={newName}
                    onChangeText={(text) => {
                      setNewName(text);
                      if (createError) setCreateError(null);
                    }}
                    placeholder="Label name"
                    placeholderTextColor={colors.textMuted}
                    maxLength={50}
                    accessibilityLabel="Label name"
                    style={styles.input}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Color</Text>
                  <ColorSwatchPicker
                    value={newColor}
                    onChange={(hex) => {
                      setNewColor(hex);
                      if (createError) setCreateError(null);
                    }}
                    colors={colors}
                    styles={styles}
                  />
                  <TextInput
                    value={newColor}
                    onChangeText={(text) => {
                      setNewColor(text);
                      if (createError) setCreateError(null);
                    }}
                    placeholder="#8B7CFF"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={7}
                    accessibilityLabel="Hex color"
                    style={[styles.input, numericText]}
                  />
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setTeamPickerOpen(true)}
                  style={({ pressed }) => [styles.pickerRow, pressed && styles.rowPressed]}
                >
                  <Text style={styles.fieldLabel}>Scope</Text>
                  <View style={styles.pickerValueWrap}>
                    <Text style={styles.pickerValue} numberOfLines={1}>
                      {selectedNewTeamLabel}
                    </Text>
                    <ChevronDown size={14} color={colors.textMuted} strokeWidth={1.75} />
                  </View>
                </Pressable>

                <View style={styles.formActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      resetCreateForm();
                      setShowCreate(false);
                    }}
                    style={({ pressed }) => [styles.secondaryButton, pressed && styles.rowPressed]}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={creating || !newName.trim()}
                    onPress={handleCreate}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      (creating || !newName.trim()) && styles.buttonDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {creating ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Create label</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {[
              { value: 'all', label: 'All' },
              { value: 'workspace', label: 'Workspace' },
              ...teamOptions.map((opt) => ({ value: String(opt.value), label: opt.label })),
            ].map((opt) => {
              const selected = teamFilter === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setTeamFilter(opt.value)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    selected && styles.filterChipActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {error ? (
            <View style={styles.card}>
              <View style={styles.errorState}>
                <AlertCircle size={18} color={colors.danger} strokeWidth={1.75} />
                <Text style={styles.errorText}>{error}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => loadLabels()}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Retry</Text>
                </Pressable>
              </View>
            </View>
          ) : loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : filteredLabels.length === 0 ? (
            <EmptyState
              icon={Tag}
              sprite="star"
              title="No labels found"
              message={
                teamFilter === 'all'
                  ? 'Create labels to categorize and filter issues across teams.'
                  : 'No labels match the selected scope filter.'
              }
              actionLabel={teamFilter === 'all' ? 'New label' : 'Show all'}
              onAction={() => {
                if (teamFilter === 'all') {
                  setShowCreate(true);
                } else {
                  setTeamFilter('all');
                }
              }}
            />
          ) : (
            <View style={styles.card}>
              {filteredLabels.map((label, index) => {
                const labelId = idOf(label);
                const isLast = index === filteredLabels.length - 1;
                const isEditing = editingId === labelId;
                const isSaving = savingId === labelId;
                const isDeleting = deletingId === labelId;
                const team = label.teamId ? teamLookup.get(String(label.teamId)) : null;
                const scopeText = team ? team.key || team.name : 'Workspace';
                const dotColor = HEX_COLOR_REGEX.test(label.color || '')
                  ? label.color
                  : colors.accent;

                if (isEditing) {
                  return (
                    <View
                      key={String(labelId)}
                      style={[styles.editBlock, !isLast && styles.rowDivider]}
                    >
                      {editError ? (
                        <Text style={styles.errorText}>{editError}</Text>
                      ) : null}

                      <TextInput
                        value={editName}
                        onChangeText={(text) => {
                          setEditName(text);
                          if (editError) setEditError(null);
                        }}
                        placeholder="Label name"
                        placeholderTextColor={colors.textMuted}
                        maxLength={50}
                        accessibilityLabel="Edit label name"
                        style={styles.input}
                      />

                      <ColorSwatchPicker
                        value={editColor}
                        onChange={(hex) => {
                          setEditColor(hex);
                          if (editError) setEditError(null);
                        }}
                        colors={colors}
                        styles={styles}
                      />

                      <TextInput
                        value={editColor}
                        onChangeText={(text) => {
                          setEditColor(text);
                          if (editError) setEditError(null);
                        }}
                        placeholder="#8B7CFF"
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={7}
                        accessibilityLabel="Edit label color"
                        style={[styles.input, numericText]}
                      />

                      <View style={styles.formActions}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={cancelEdit}
                          style={({ pressed }) => [
                            styles.secondaryButton,
                            pressed && styles.rowPressed,
                          ]}
                        >
                          <Text style={styles.secondaryButtonText}>Cancel</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={isSaving || !editName.trim()}
                          onPress={() => handleSaveEdit(labelId)}
                          style={({ pressed }) => [
                            styles.primaryButton,
                            (isSaving || !editName.trim()) && styles.buttonDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          {isSaving ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                          ) : (
                            <Text style={styles.primaryButtonText}>Save</Text>
                          )}
                        </Pressable>
                      </View>
                    </View>
                  );
                }

                return (
                  <View
                    key={String(labelId)}
                    style={[styles.labelRow, !isLast && styles.rowDivider]}
                  >
                    <View style={[styles.labelDot, { backgroundColor: dotColor }]} />
                    <View style={styles.labelInfo}>
                      <Text style={styles.labelName} numberOfLines={1}>
                        {label.name}
                      </Text>
                      <Text style={[styles.labelMeta, numericText]}>
                        {scopeText} · {dotColor}
                      </Text>
                    </View>
                    <View style={styles.rowActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${label.name}`}
                        onPress={() => startEdit(label)}
                        style={({ pressed }) => [styles.actionIcon, pressed && styles.rowPressed]}
                      >
                        <Pencil size={15} color={colors.textSecondary} strokeWidth={1.75} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${label.name}`}
                        disabled={isDeleting}
                        onPress={() => confirmDelete(label)}
                        style={({ pressed }) => [styles.actionIcon, pressed && styles.rowPressed]}
                      >
                        {isDeleting ? (
                          <ActivityIndicator size="small" color={colors.danger} />
                        ) : (
                          <Trash2 size={15} color={colors.danger} strokeWidth={1.75} />
                        )}
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <PickerSheet
        visible={teamPickerOpen}
        title="Scope"
        options={teamOptions}
        value={newTeamId}
        allowClear
        clearLabel="Workspace-wide"
        onCommit={(next) => {
          setTeamPickerOpen(false);
          setNewTeamId(next || null);
        }}
        onClose={() => setTeamPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

function ColorSwatchPicker({ value, onChange, colors, styles }) {
  const normalized = String(value || '').trim().toLowerCase();
  return (
    <View style={styles.swatchGrid}>
      {COLOR_SWATCHES.map((hex) => {
        const selected = normalized === hex.toLowerCase();
        return (
          <Pressable
            key={hex}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Color ${hex}`}
            onPress={() => onChange(hex)}
            style={({ pressed }) => [
              styles.swatchButton,
              { backgroundColor: hex },
              selected && { borderColor: colors.textPrimary, borderWidth: 2 },
              pressed && styles.pressed,
            ]}
          >
            {selected ? <Check size={14} color="#101113" strokeWidth={2.5} /> : null}
          </Pressable>
        );
      })}
    </View>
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
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : radii.lg;
  const outlineBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1;
  const outlineBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1;
  const outlineBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : 1;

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
    headerActionButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: buttonRadius,
      backgroundColor: accentBg,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
    },
    headerActionText: {
      fontSize: 13,
      fontWeight: isRetro ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    content: {
      padding: spacing.lg,
      gap: spacing.lg,
      paddingBottom: spacing.xxl,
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
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: fonts.body,
    },
    swatchGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    swatchButton: {
      width: 36,
      height: 36,
      borderRadius: isRetro ? 4 : isComic ? 6 : 9999,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: isRetro || isComic ? 1.5 : 1,
      borderColor: isRetro || isComic ? penColor : 'transparent',
    },
    pickerRow: {
      minHeight: minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      borderRadius: inputRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    pickerValueWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.xs,
    },
    pickerValue: {
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    formActions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    primaryButton: {
      minHeight: minTouchTarget,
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
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderRightWidth: isSky ? 0 : outlineBorderRightWidth,
      borderBottomWidth: isSky ? 0 : outlineBorderBottomWidth,
      borderColor: cardBorderColor,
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
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : radii.md,
      borderWidth: outlineBorderWidth,
      borderColor: colors.danger,
      backgroundColor: colors.background,
    },
    errorState: {
      padding: spacing.lg,
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.danger,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    filterChip: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      borderWidth: isSky ? 0 : outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.surface,
    },
    filterChipActive: {
      backgroundColor: colors.surfaceActive,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.textSecondary,
    },
    filterChipText: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      color: colors.textPrimary,
    },
    loadingWrap: {
      paddingVertical: spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    labelRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.md,
    },
    labelDot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      borderWidth: isRetro ? 1 : 0,
      borderColor: colors.ink,
    },
    labelInfo: {
      flex: 1,
      gap: 2,
    },
    labelName: {
      fontSize: 15,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    labelMeta: {
      fontSize: 12,
      color: colors.textMuted,
    },
    rowActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    actionIcon: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isRetro ? 4 : radii.md,
    },
    editBlock: {
      padding: spacing.lg,
      gap: spacing.md,
      backgroundColor: colors.surfaceHover,
    },
  });
}
