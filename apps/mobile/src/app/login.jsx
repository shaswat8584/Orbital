import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { AlertCircle, CheckCircle2, Orbit } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext.jsx';
import { PixelSprite } from '../components/PixelSprite.jsx';
import { RetroDots } from '../components/RetroDots.jsx';
import { minTouchTarget, numericText, radii, spacing, useTheme } from '../lib/theme.js';

function GithubIcon({ color }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"
      />
    </Svg>
  );
}

function GoogleIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <Path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <Path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </Svg>
  );
}

export default function LoginScreen() {
  const { colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts } = useTheme();
  const styles = useMemo(
    () => createStyles(colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts),
    [colors, isSky, isInk, isSketch, isLagoon, isComic, isRetro, fonts]
  );
  const { signIn, signInWithOAuth, resetPassword, configError, oauthError, clearOAuthError } =
    useAuth();
  const [oauthProvider, setOauthProvider] = useState(null);
  const [mode, setMode] = useState('signin'); // 'signin' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [focusedField, setFocusedField] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const isForgot = mode === 'forgot';
  const canSubmit = !configError && !submitting && email.trim().length > 0 && (isForgot || password.length > 0);

  const displayError = error || oauthError;

  async function handleSubmit() {
    if (!canSubmit) return;
    setError(null);
    clearOAuthError?.();
    setNotice(null);
    setSubmitting(true);

    try {
      if (isForgot) {
        const result = await resetPassword(email);
        if (result.error) {
          setError(result.error);
        } else {
          setNotice('Password reset instructions sent if an account exists for that email.');
        }
      } else {
        const result = await signIn({ email, password });
        if (result.error) {
          setError(result.error);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOAuth(provider) {
    if (configError || submitting || oauthProvider) return;
    setError(null);
    clearOAuthError?.();
    setNotice(null);
    setOauthProvider(provider);
    try {
      const result = await signInWithOAuth(provider);
      if (result.error) {
        setError(result.error);
      }
    } finally {
      setOauthProvider(null);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <RetroDots maskTop={isRetro} />
      {isRetro ? (
        <View style={styles.retroTopBar}>
          <Text style={styles.retroTopBarTitle}>
            {isForgot ? 'Orbital / Reset password' : 'Orbital / Sign in'}
          </Text>
        </View>
      ) : null}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            {isRetro ? (
              <View style={styles.windowBar}>
                <Text style={styles.windowBarTitle}>
                  {isForgot ? 'Password reset' : 'Sign in'}
                </Text>
                <View style={styles.windowDots}>
                  <View style={[styles.windowDot, { backgroundColor: '#A9D9BC' }]} />
                  <View style={[styles.windowDot, { backgroundColor: '#F6BE96' }]} />
                  <View style={[styles.windowDot, { backgroundColor: '#D9695F' }]} />
                </View>
              </View>
            ) : null}
            <View style={styles.cardBody}>
              <View style={styles.headerRow}>
                <View style={styles.header}>
                  <View style={styles.monogram}>
                    <Orbit color={isRetro ? colors.accent : colors.accent} size={20} strokeWidth={2} />
                  </View>
                  <Text style={styles.title}>{isForgot ? 'Reset password' : 'Sign in to Orbital'}</Text>
                  <Text style={styles.subtitle}>
                    {isForgot
                      ? 'Enter your email address to receive a password reset link.'
                      : 'Fast issue tracking for your engineering team.'}
                  </Text>
                </View>
                {isRetro ? (
                  <View style={styles.retroScene}>
                    <PixelSprite name="planet" scale={2.6} />
                    <View style={styles.sceneRight}>
                      <PixelSprite name="star" scale={1.8} />
                      <PixelSprite name="rocket" scale={2} />
                    </View>
                  </View>
                ) : null}
              </View>

          {configError ? (
            <View style={styles.errorBanner}>
              <AlertCircle color={colors.danger} size={16} />
              <Text style={styles.errorText}>{configError}</Text>
            </View>
          ) : null}

          {displayError ? (
            <View style={styles.errorBanner}>
              <AlertCircle color={colors.danger} size={16} />
              <Text style={styles.errorText}>{displayError}</Text>
            </View>
          ) : null}

          {notice ? (
            <View style={styles.noticeBanner}>
              <CheckCircle2 color={colors.success} size={16} />
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onBlur={() => setFocusedField(null)}
                onChangeText={setEmail}
                onFocus={() => setFocusedField('email')}
                placeholder="you@company.com"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, focusedField === 'email' && styles.inputFocused]}
                value={email}
              />
            </View>

            {!isForgot ? (
              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Password</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => {
                      setMode('forgot');
                      setError(null);
                      clearOAuthError?.();
                      setNotice(null);
                    }}
                  >
                    <Text style={styles.inlineLink}>Forgot password</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  autoCapitalize="none"
                  autoComplete="password"
                  onBlur={() => setFocusedField(null)}
                  onChangeText={setPassword}
                  onFocus={() => setFocusedField('password')}
                  onSubmitEditing={handleSubmit}
                  placeholder="Enter password"
                  placeholderTextColor={colors.textMuted}
                  returnKeyType="go"
                  secureTextEntry
                  style={[styles.input, focusedField === 'password' && styles.inputFocused]}
                  value={password}
                />
              </View>
            ) : null}

            <TouchableOpacity
              accessibilityRole="button"
              disabled={!canSubmit}
              onPress={handleSubmit}
              style={[styles.primaryButton, !canSubmit && styles.buttonDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.onAccent} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {isForgot ? 'Send reset link' : 'Sign in'}
                </Text>
              )}
            </TouchableOpacity>

            {isForgot ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setMode('signin');
                  setError(null);
                  clearOAuthError?.();
                  setNotice(null);
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Back to sign in</Text>
              </TouchableOpacity>
            ) : (
              <>
                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>Or continue with</Text>
                  <View style={styles.dividerLine} />
                </View>
                <View style={styles.oauthRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={Boolean(configError || submitting || oauthProvider)}
                    onPress={() => handleOAuth('github')}
                    style={[styles.oauthButton, (configError || submitting || oauthProvider) && styles.buttonDisabled]}
                  >
                    {oauthProvider === 'github' ? (
                      <ActivityIndicator color={colors.textPrimary} size="small" />
                    ) : (
                      <>
                        <GithubIcon color={colors.textPrimary} />
                        <Text style={styles.oauthButtonText}>GitHub</Text>
                      </>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={Boolean(configError || submitting || oauthProvider)}
                    onPress={() => handleOAuth('google')}
                    style={[styles.oauthButton, (configError || submitting || oauthProvider) && styles.buttonDisabled]}
                  >
                    {oauthProvider === 'google' ? (
                      <ActivityIndicator color={colors.textPrimary} size="small" />
                    ) : (
                      <>
                        <GoogleIcon />
                        <Text style={styles.oauthButtonText}>Google</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>New to Orbital?</Text>
            <Link asChild href="/register">
              <TouchableOpacity accessibilityRole="link" hitSlop={8}>
                <Text style={styles.inlineLink}>Create account</Text>
              </TouchableOpacity>
            </Link>
          </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  const buttonRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isSky || isInk || isLagoon ? 9999 : radii.md;
  const buttonBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isLagoon ? 1 : 0;
  const buttonBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : isLagoon ? colors.border : 'transparent';
  const inputRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isSky ? 16 : isInk ? 10 : radii.md;
  const controlBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : isSky ? 0 : 1;
  const controlBorderRightWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1;
  const controlBorderBottomWidth = isRetro || isComic ? 4 : isSketch ? 2 : isInk ? 1.5 : isSky ? 0 : 1;
  const controlBorderColor = isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border;
  const bannerRadius = isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : radii.md;
  const bannerBorderWidth = isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1;

  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    retroTopBar: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      backgroundColor: colors.headerBg,
      borderBottomWidth: 2,
      borderBottomColor: colors.ink,
    },
    retroTopBarTitle: {
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fonts.heading,
    },
    container: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: isRetro ? spacing.lg : spacing.xl,
      gap: spacing.xl,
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
    cardBody: {
      padding: spacing.lg,
      gap: spacing.lg,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    header: {
      flex: 1,
      gap: spacing.sm,
    },
    retroScene: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    sceneRight: {
      alignItems: 'flex-end',
      gap: 2,
    },
    monogram: {
      width: 40,
      height: 40,
      borderRadius: isRetro ? 4 : isComic ? 6 : isSketch ? 10 : isLagoon ? 14 : isSky ? 9999 : radii.lg,
      backgroundColor: isRetro
        ? colors.surfaceActive
        : isSky
          ? colors.tints?.sky || colors.surfaceHover
          : colors.background,
      borderWidth: controlBorderWidth,
      borderColor: controlBorderColor,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    monogramText: {
      ...numericText,
      color: colors.textPrimary,
      fontSize: 12,
      fontWeight: '600',
    },
    title: {
      color: isRetro ? colors.accent : colors.textPrimary,
      fontSize: 24,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '600',
      fontFamily: fonts.heading,
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
    },
    form: {
      gap: spacing.lg,
    },
    field: {
      gap: spacing.sm,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    label: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
    },
    input: {
      minHeight: minTouchTarget,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: controlBorderWidth,
      borderRightWidth: controlBorderRightWidth,
      borderBottomWidth: controlBorderBottomWidth,
      borderColor: controlBorderColor,
      borderRadius: inputRadius,
      color: colors.textPrimary,
      fontSize: 15,
      fontFamily: fonts.body,
      paddingHorizontal: spacing.md,
    },
    inputFocused: {
      borderWidth: isRetro || isComic ? 2 : isSketch || isInk ? 1.5 : 1,
      borderColor: colors.accent,
    },
    primaryButton: {
      minHeight: minTouchTarget,
      backgroundColor: useAccentFill ? colors.accentFill : colors.accent,
      borderRadius: buttonRadius,
      borderWidth: buttonBorderWidth,
      borderRightWidth: buttonBorderRightWidth,
      borderBottomWidth: buttonBorderBottomWidth,
      borderColor: buttonBorderColor,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    primaryButtonText: {
      color: colors.onAccent,
      fontSize: 15,
      fontWeight: fonts.semibold ? '400' : useAccentFill ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
    },
    secondaryButton: {
      minHeight: minTouchTarget,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: controlBorderWidth,
      borderRightWidth: controlBorderRightWidth,
      borderBottomWidth: controlBorderBottomWidth,
      borderColor: controlBorderColor,
      borderRadius: buttonRadius,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    secondaryButtonText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
    },
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: isRetro || isComic || isSketch ? penColor : isInk ? edgeColor : colors.border,
    },
    dividerText: {
      fontSize: 12,
      color: colors.textMuted,
      fontFamily: fonts.body,
    },
    oauthRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    oauthButton: {
      flex: 1,
      minHeight: minTouchTarget,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      borderWidth: controlBorderWidth,
      borderRightWidth: controlBorderRightWidth,
      borderBottomWidth: controlBorderBottomWidth,
      borderColor: controlBorderColor,
      borderRadius: buttonRadius,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    oauthButtonText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderWidth: bannerBorderWidth,
      borderColor: colors.danger,
      borderRadius: bannerRadius,
      padding: spacing.md,
    },
    errorText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
    },
    noticeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderWidth: bannerBorderWidth,
      borderColor: colors.success,
      borderRadius: bannerRadius,
      padding: spacing.md,
    },
    noticeText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    footerText: {
      color: colors.textSecondary,
      fontSize: 14,
      fontFamily: fonts.body,
    },
    inlineLink: {
      color: colors.accent,
      fontSize: 14,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
    },
  });
}
