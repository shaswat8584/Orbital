import { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext.jsx';
import { RetroDots } from '../../components/RetroDots.jsx';
import { minTouchTarget, radii, spacing, useTheme } from '../../lib/theme.js';
import { privacyPolicyUrl } from '../../lib/legal.js';

const WHAT_GOES = [
  'Your name, email address, profile picture and GitHub link',
  'Your sign-in, API keys, push notification tokens, saved views and notifications',
  'Workspaces where you are the only member, with everything in them',
  'Your place in every other workspace and team',
];

const WHAT_STAYS = [
  'Issues, comments and history you added to workspaces other people use stay there, shown as written by "Deleted user". Your teammates still need them.',
];

export default function DeleteAccountScreen() {
  const router = useRouter();
  const { user, apiClient, signOut } = useAuth();
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );

  const [emailInput, setEmailInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const [blocking, setBlocking] = useState([]);
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const accountEmail = user?.email || '';
  const matches =
    accountEmail.length > 0 && emailInput.trim().toLowerCase() === accountEmail.toLowerCase();

  const handleBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/settings');
  }, [router]);

  const handleDelete = useCallback(async () => {
    if (!matches || deleting) return;
    setDeleting(true);
    setError(null);
    setBlocking([]);
    try {
      await apiClient.delete('/auth/me', { body: { email: emailInput.trim() } });
      // The server already removed the account; this only clears the session on this phone.
      await signOut();
    } catch (err) {
      if (!mountedRef.current) return;
      if (err?.code === 'OWNS_SHARED_WORKSPACES' && Array.isArray(err.details)) {
        setBlocking(err.details);
      }
      setError(err?.message || 'Could not delete your account. Check your connection and try again.');
      setDeleting(false);
    }
  }, [apiClient, deleting, emailInput, matches, signOut]);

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
          Delete account
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.lead}>
            {"This permanently deletes your Orbital account. It can't be undone."}
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>What is deleted</Text>
            {WHAT_GOES.map((line) => (
              <Text key={line} style={styles.bullet}>{`•  ${line}`}</Text>
            ))}
            <Text style={[styles.cardTitle, styles.cardTitleSpaced]}>What stays</Text>
            {WHAT_STAYS.map((line) => (
              <Text key={line} style={styles.bullet}>{`•  ${line}`}</Text>
            ))}
            <Text style={styles.note}>
              If you are the only owner of a workspace other people use, make someone else an owner
              or delete that workspace first.
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(privacyPolicyUrl())}
              style={styles.linkButton}
            >
              <Text style={styles.link}>Read the privacy policy</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>
              Type <Text style={styles.email}>{accountEmail}</Text> to confirm
            </Text>
            <TextInput
              value={emailInput}
              onChangeText={(text) => {
                setEmailInput(text);
                if (error) setError(null);
              }}
              placeholder={accountEmail}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              accessibilityLabel="Email address of this account"
              editable={!deleting}
              style={styles.textInput}
            />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            {blocking.length > 0 ? (
              <View style={styles.blockList}>
                {blocking.map((ws) => (
                  <Text key={ws.id} style={styles.bullet}>{`•  ${ws.name}`}</Text>
                ))}
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete my account"
              onPress={handleDelete}
              disabled={!matches || deleting}
              style={({ pressed }) => [
                styles.dangerButton,
                (!matches || deleting) && styles.buttonDisabled,
                pressed && styles.pressed,
              ]}
            >
              {deleting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Trash2 size={16} color="#FFFFFF" strokeWidth={1.75} />
              )}
              <Text style={styles.dangerButtonText}>
                {deleting ? 'Deleting account...' : 'Delete my account'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Same theme shapes as the other stack screens (see labels/index.jsx).
function createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts) {
  const penColor = colors.ink || colors.border;
  const edgeColor = colors.edge || colors.border;
  const lineColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;
  const thick = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1;
  const shadowRight = isRetro || isComic ? 4 : isSketch ? 2 : thick;
  const shadowBottom = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 3 : thick;
  const cardRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 12 : isLagoon || isInk ? 16 : isSky ? 24 : radii.xl;
  const controlRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isInk ? 10 : radii.lg;
  const buttonRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.lg;
  const pen = isRetro || isComic || isSketch;

  return StyleSheet.create({
    flex: { flex: 1 },
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: isRetro ? colors.headerBg : isSky ? colors.background : colors.surface,
      borderBottomWidth: thick,
      borderBottomColor: lineColor,
      gap: spacing.sm,
    },
    headerTitle: {
      flex: 1,
      fontSize: isRetro || isSky ? 18 : 15,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    headerSpacer: { width: minTouchTarget },
    iconButton: {
      width: minTouchTarget,
      height: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: buttonRadius,
      backgroundColor: isSky ? colors.surface : colors.surfaceHover,
      borderWidth: thick,
      borderRightWidth: isRetro || isComic ? 3 : isSketch ? 2 : thick,
      borderBottomWidth: isRetro || isComic ? 3 : isSketch ? 2 : thick,
      borderColor: lineColor,
    },
    pressed: { opacity: 0.85 },
    content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl },
    lead: { fontSize: 15, lineHeight: 22, color: colors.textPrimary, fontFamily: fonts.body },
    card: {
      backgroundColor: colors.surface,
      borderRadius: cardRadius,
      borderWidth: thick,
      borderRightWidth: shadowRight,
      borderBottomWidth: shadowBottom,
      borderColor: lineColor,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    cardTitle: {
      fontSize: isRetro ? 16 : 14,
      fontWeight: fonts.heading ? '400' : '600',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    cardTitleSpaced: { marginTop: spacing.sm },
    bullet: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, fontFamily: fonts.body },
    note: { fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: spacing.sm, fontFamily: fonts.body },
    linkButton: { minHeight: minTouchTarget, justifyContent: 'center' },
    link: { fontSize: 14, color: colors.accent, textDecorationLine: 'underline', fontFamily: fonts.body },
    fieldLabel: { fontSize: 14, color: colors.textSecondary, fontFamily: fonts.body },
    email: { fontWeight: '600', color: colors.textPrimary },
    textInput: {
      minHeight: minTouchTarget,
      borderWidth: pen ? 2 : isInk ? 1.5 : 1,
      borderColor: lineColor,
      borderRadius: controlRadius,
      paddingHorizontal: spacing.md,
      fontSize: 15,
      color: colors.textPrimary,
      backgroundColor: colors.background,
    },
    blockList: { gap: spacing.xs },
    errorText: { fontSize: 13, lineHeight: 18, color: colors.danger },
    dangerButton: {
      minHeight: minTouchTarget,
      marginTop: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      borderRadius: buttonRadius,
      backgroundColor: colors.danger,
      borderWidth: pen ? 2 : 0,
      borderRightWidth: pen ? (isSketch ? 2 : 4) : 0,
      borderBottomWidth: pen ? (isSketch ? 2 : 4) : 0,
      borderColor: penColor,
    },
    dangerButtonText: {
      fontSize: 15,
      fontWeight: isRetro ? '400' : '600',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: '#FFFFFF',
    },
    buttonDisabled: { opacity: 0.45 },
  });
}
