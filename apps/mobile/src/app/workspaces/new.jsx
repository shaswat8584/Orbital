import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertCircle, ArrowLeft } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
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

function toSlug(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

export default function NewWorkspaceScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const { switchWorkspace, retry } = useWorkspace();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const submitLockRef = useRef(false);

  const effectiveSlug = slugTouched ? slug : toSlug(name);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/settings');
    }
  }, [router]);

  const handleNameChange = useCallback(
    (nextName) => {
      setName(nextName);
      if (error) setError(null);
    },
    [error]
  );

  const handleSlugChange = useCallback(
    (nextSlug) => {
      setSlugTouched(true);
      setSlug(nextSlug.toLowerCase());
      if (error) setError(null);
    },
    [error]
  );

  const handleCreate = useCallback(async () => {
    if (submitLockRef.current) return;

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Workspace name must be at least 2 characters long.');
      return;
    }
    if (trimmedName.length > 80) {
      setError('Workspace name must be 80 characters or fewer.');
      return;
    }

    const trimmedSlug = effectiveSlug.trim().toLowerCase();
    if (trimmedSlug && !SLUG_REGEX.test(trimmedSlug)) {
      setError('Slug must use lowercase letters, numbers, and single hyphens.');
      return;
    }

    const payload = { name: trimmedName };
    if (trimmedSlug && slugTouched) {
      payload.slug = trimmedSlug;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const result = await apiClient.post('/workspaces', payload);
      const createdId = idOf(result?.workspace || result);
      if (createdId) {
        switchWorkspace(createdId);
      }
      retry('workspaces');
      router.replace('/(tabs)');
    } catch (err) {
      setError(err?.message || 'Unable to create workspace. Try again.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }, [apiClient, effectiveSlug, name, retry, router, slugTouched, switchWorkspace]);

  const submitDisabled = submitting || name.trim().length < 2;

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
          New workspace
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Workspace details</Text>
            <View style={styles.card}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Name</Text>
                <TextInput
                  value={name}
                  onChangeText={handleNameChange}
                  editable={!submitting}
                  placeholder="Acme Engineering"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={80}
                  accessibilityLabel="Workspace name"
                  style={styles.input}
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.fieldLabel}>URL slug</Text>
                  <Text style={styles.fieldHint}>Optional</Text>
                </View>
                <TextInput
                  value={effectiveSlug}
                  onChangeText={handleSlugChange}
                  editable={!submitting}
                  placeholder="acme-engineering"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Workspace URL slug"
                  style={[styles.input, numericText]}
                />
                <Text style={styles.helperText}>
                  Lowercase letters, numbers, and single hyphens.
                </Text>
              </View>
            </View>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <AlertCircle size={16} color={colors.danger} strokeWidth={1.75} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={submitDisabled}
            onPress={handleCreate}
            style={({ pressed }) => [
              styles.primaryButton,
              submitDisabled && styles.buttonDisabled,
              pressed && !submitDisabled && styles.buttonPressed,
            ]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Text style={styles.primaryButtonText}>Create workspace</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
    content: {
      padding: spacing.lg,
      gap: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    section: {
      gap: spacing.sm,
    },
    sectionTitle: {
      fontSize: isRetro ? 16 : isSky ? 14 : 13,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: isRetro ? colors.accent : isSky ? colors.textPrimary : colors.textSecondary,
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
    fieldLabel: {
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '600',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    fieldHint: {
      fontSize: 12,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    input: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: inputRadius,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: cardBorderColor,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: fonts.body,
    },
    helperText: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon ? 14 : isSky ? 16 : radii.lg,
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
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
    buttonDisabled: {
      opacity: 0.5,
    },
    buttonPressed: {
      opacity: 0.85,
    },
  });
}
