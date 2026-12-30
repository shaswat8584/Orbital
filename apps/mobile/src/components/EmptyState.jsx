import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { minTouchTarget, radii, spacing, useTheme } from '../lib/theme.js';
import { PixelSprite } from './PixelSprite.jsx';

export function EmptyState({ title, message, actionLabel, onAction, icon, sprite = 'planet' }) {
  const { colors, isSky, isRetro, fonts } = useTheme();
  const styles = useMemo(() => createStyles(colors, isSky, isRetro, fonts), [colors, isSky, isRetro, fonts]);

  const renderIcon = () => {
    if (!icon) return null;
    if (React.isValidElement(icon)) return icon;
    const IconComponent = icon;
    return <IconComponent size={20} color={colors.textMuted} strokeWidth={1.75} />;
  };

  return (
    <View style={styles.container}>
      {isRetro ? (
        <View style={styles.spriteRow}>
          <PixelSprite name="spark" scale={2} />
          <PixelSprite name={sprite} scale={3} />
          <PixelSprite name="star" scale={2} />
        </View>
      ) : icon ? (
        <View style={styles.iconFrame}>{renderIcon()}</View>
      ) : null}
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && typeof onAction === 'function' ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors, isSky, isRetro, fonts) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      gap: spacing.sm,
      borderRadius: isRetro ? 4 : isSky ? 24 : radii.xl,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: colors.surface,
    },
    spriteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    iconFrame: {
      width: 40,
      height: 40,
      borderRadius: isSky ? 9999 : radii.lg,
      borderWidth: isSky ? 0 : 1,
      borderColor: colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    title: {
      fontSize: 16,
      lineHeight: 22,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '500',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    message: {
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
      color: colors.textSecondary,
      textAlign: 'center',
      maxWidth: 320,
    },
    button: {
      marginTop: spacing.sm,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isRetro || isSky ? colors.accentFill : colors.surfaceHover,
    },
    buttonPressed: {
      backgroundColor: colors.surfaceActive,
      opacity: 0.9,
    },
    buttonText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: isRetro ? '400' : isSky ? '600' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: isRetro || isSky ? colors.onAccent : colors.textPrimary,
    },
  });

export default EmptyState;
