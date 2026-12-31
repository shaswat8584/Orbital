import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { idOf } from '../../lib/issues.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../../lib/theme.js';

const EXPIRY_OPTIONS = [
  { label: 'No expiry', value: '' },
  { label: '30 days', value: '30' },
  { label: '90 days', value: '90' },
  { label: '1 year', value: '365' },
];

function formatDate(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function isExpired(expiresAt) {
  if (!expiresAt) return false;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() < Date.now();
}

export default function ApiKeysScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Create form state
  const [nameInput, setNameInput] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('90');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  // Newly created raw token (shown once)
  const [createdToken, setCreatedToken] = useState(null); // { name, rawKey }

  // Revoke state
  const [revokingId, setRevokingId] = useState(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadKeys = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await apiClient.get('/api-keys');
        if (!mountedRef.current) return;
        setKeys(Array.isArray(res) ? res : []);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to load API keys.');
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiClient]
  );

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleCreate = useCallback(async () => {
    if (creating) return;
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setCreateError('Enter a name for this API key.');
      return;
    }
    if (trimmed.length > 100) {
      setCreateError('Key name must be 100 characters or fewer.');
      return;
    }

    const payload = { name: trimmed };
    if (expiresInDays) {
      payload.expiresInDays = Number(expiresInDays);
    }

    setCreating(true);
    setCreateError(null);

    try {
      const res = await apiClient.post('/api-keys', payload);
      if (!mountedRef.current) return;
      const newKey = res?.apiKey ?? null;
      const rawKey = res?.rawKey ?? null;
      if (newKey) {
        setKeys((prev) => [newKey, ...prev]);
      } else {
        await loadKeys({ isRefresh: true });
      }
      if (rawKey) {
        setCreatedToken({
          name: newKey?.name || trimmed,
          rawKey,
        });
      }
      setNameInput('');
    } catch (err) {
      if (!mountedRef.current) return;
      setCreateError(err?.message || 'Unable to create API key.');
    } finally {
      if (mountedRef.current) {
        setCreating(false);
      }
    }
  }, [apiClient, creating, expiresInDays, loadKeys, nameInput]);

  const performRevoke = useCallback(
    async (keyId) => {
      if (!keyId || revokingId) return;
      setRevokingId(keyId);
      setError(null);

      try {
        await apiClient.delete(`/api-keys/${encodeURIComponent(keyId)}`);
        if (!mountedRef.current) return;
        setKeys((prev) => prev.filter((item) => String(idOf(item)) !== String(keyId)));
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err?.message || 'Unable to revoke API key.');
      } finally {
        if (mountedRef.current) {
          setRevokingId(null);
        }
      }
    },
    [apiClient, revokingId]
  );

  const confirmRevoke = useCallback(
    (item) => {
      const keyId = idOf(item);
      if (!keyId) return;
      Alert.alert(
        'Revoke API key',
        `Revoke "${item.name || 'API key'}". Any MCP clients or scripts using this key will stop working immediately.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Revoke',
            style: 'destructive',
            onPress: () => performRevoke(keyId),
          },
        ]
      );
    },
    [performRevoke]
  );

  const confirmDismissToken = useCallback(() => {
    Alert.alert(
      'Hide API key',
      'This key will not be shown again after you dismiss it.',
      [
        { text: 'Keep visible', style: 'cancel' },
        {
          text: 'I have copied it',
          onPress: () => setCreatedToken(null),
        },
      ]
    );
  }, []);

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
        <Text style={styles.headerTitle}>API keys</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Refresh API keys"
          onPress={() => loadKeys({ isRefresh: true })}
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
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadKeys({ isRefresh: true })}
            tintColor={colors.accent}
          />
        }
      >
        {/* One-time token reveal card */}
        {createdToken ? (
          <View style={styles.revealCard}>
            <View style={styles.revealHeader}>
              <Check size={16} color={colors.success} strokeWidth={2} />
              <Text style={styles.revealTitle}>Key created: {createdToken.name}</Text>
            </View>
            <Text style={styles.mutedText}>
              Long-press to select and copy this key now. It will not be shown again.
            </Text>
            <View style={styles.tokenBox}>
              <Text
                selectable
                accessibilityLabel="New API key value"
                style={[styles.tokenText, numericText]}
              >
                {createdToken.rawKey}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={confirmDismissToken}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.buttonPressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>Done</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Create API key form */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Create key</Text>
          <View style={styles.card}>
            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                value={nameInput}
                onChangeText={(text) => {
                  setNameInput(text);
                  if (createError) setCreateError(null);
                }}
                placeholder="e.g. MCP desktop client"
                placeholderTextColor={colors.textMuted}
                maxLength={100}
                autoCapitalize="none"
                accessibilityLabel="API key name"
                style={styles.textInput}
              />
            </View>

            <View style={[styles.formField, styles.rowDividerTop]}>
              <Text style={styles.fieldLabel}>Expiration</Text>
              <View style={styles.segmentRow}>
                {EXPIRY_OPTIONS.map((opt) => {
                  const selected = expiresInDays === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setExpiresInDays(opt.value)}
                      style={[
                        styles.segmentButton,
                        selected && styles.segmentButtonActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          selected && styles.segmentTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.formFooter, styles.rowDividerTop]}>
              <View style={styles.formStatus}>
                {createError ? (
                  <Text style={styles.errorText}>{createError}</Text>
                ) : (
                  <Text style={styles.mutedText}>Used for REST API and MCP clients.</Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={handleCreate}
                disabled={creating}
                style={({ pressed }) => [
                  styles.primaryButton,
                  creating && styles.buttonDisabled,
                  pressed && styles.buttonPressed,
                ]}
              >
                {creating ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <>
                    <Plus size={14} color={colors.onAccent} strokeWidth={2} />
                    <Text style={styles.primaryButtonText}>Create key</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>

        {/* Active keys list */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Active keys</Text>
            <Text style={[styles.countText, numericText]}>{keys.length}</Text>
          </View>

          {error ? (
            <View style={styles.bannerCard}>
              <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
              <View style={styles.bannerContent}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => loadKeys()}
                  style={styles.secondaryButtonSmall}
                >
                  <Text style={styles.secondaryButtonText}>Retry</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.card}>
            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={styles.mutedText}>Loading API keys</Text>
              </View>
            ) : keys.length === 0 ? (
              <View style={styles.emptyRow}>
                <KeyRound size={16} color={colors.textMuted} strokeWidth={1.75} />
                <Text style={styles.mutedText}>No API keys created yet.</Text>
              </View>
            ) : (
              keys.map((item, index) => {
                const keyId = idOf(item);
                const isLast = index === keys.length - 1;
                const expired = isExpired(item.expiresAt);
                const isBusy = revokingId === keyId;

                return (
                  <View
                    key={String(keyId || index)}
                    style={[styles.keyRow, !isLast && styles.rowDivider]}
                  >
                    <View style={styles.keyInfo}>
                      <View style={styles.keyHeader}>
                        <Text style={styles.keyName} numberOfLines={1}>
                          {item.name || 'API key'}
                        </Text>
                        {expired ? (
                          <Text style={styles.expiredBadge}>Expired</Text>
                        ) : null}
                      </View>
                      <Text style={[styles.keyPrefix, numericText]}>
                        {item.keyPrefix || 'orb_...'}
                      </Text>
                      <Text style={[styles.keyMeta, numericText]}>
                        {`Last used: ${formatDate(item.lastUsedAt)} · Expires: ${
                          item.expiresAt ? formatDate(item.expiresAt) : 'Never'
                        }`}
                      </Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Revoke ${item.name || 'API key'}`}
                      onPress={() => confirmRevoke(item)}
                      disabled={Boolean(revokingId)}
                      style={({ pressed }) => [
                        styles.revokeButton,
                        Boolean(revokingId) && styles.buttonDisabled,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.danger} />
                      ) : (
                        <Trash2 size={16} color={colors.danger} strokeWidth={1.75} />
                      )}
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>
        </View>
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
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : radii.md;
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
      paddingVertical: spacing.xl,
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
    revealCard: {
      padding: spacing.lg,
      gap: spacing.md,
      borderRadius: cardRadius,
      borderWidth: cardBorderWidth,
      borderRightWidth: cardBorderRightWidth,
      borderBottomWidth: cardBorderBottomWidth,
      borderColor: isRetro || isComic || isSketch ? penColor : colors.success,
      backgroundColor: colors.surface,
    },
    revealHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    revealTitle: {
      flex: 1,
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    tokenBox: {
      padding: spacing.md,
      borderRadius: inputRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    tokenText: {
      color: colors.textPrimary,
      fontSize: 13,
      lineHeight: 20,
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
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    rowDividerTop: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    rowPressed: {
      opacity: 0.75,
    },
    formField: {
      padding: spacing.lg,
      gap: spacing.sm,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textSecondary,
    },
    textInput: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: inputRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    segmentRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    segmentButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
    },
    segmentButtonActive: {
      backgroundColor: useAccentFill ? colors.accentFill : colors.surfaceActive,
      borderColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : isSky ? colors.accentFill : colors.textSecondary,
    },
    segmentText: {
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    segmentTextActive: {
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: useAccentFill ? colors.onAccent : colors.textPrimary,
    },
    formFooter: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    formStatus: {
      minHeight: 18,
    },
    primaryButton: {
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
    primaryButtonText: {
      fontSize: 14,
      fontWeight: fonts.heading || fonts.semibold ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.onAccent,
    },
    secondaryButtonSmall: {
      minHeight: minTouchTarget,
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
    buttonDisabled: {
      opacity: 0.5,
    },
    buttonPressed: {
      opacity: 0.85,
    },
    emptyRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    keyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.lg,
      gap: spacing.md,
    },
    keyInfo: {
      flex: 1,
      gap: spacing.xs,
    },
    keyHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    keyName: {
      flexShrink: 1,
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    expiredBadge: {
      fontSize: 11,
      fontFamily: fonts.semibold,
      color: colors.warning,
    },
    keyPrefix: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    keyMeta: {
      fontSize: 12,
      color: colors.textMuted,
    },
    revokeButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isRetro ? 4 : isComic ? 6 : radii.md,
      borderWidth: outlineBorderWidth,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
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
  });
}
