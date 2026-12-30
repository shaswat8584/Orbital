import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing, useTheme } from '../lib/theme.js';

export function StatusPill({ status }) {
  const { colors, isSky, isRetro, fonts } = useTheme();
  const styles = useMemo(() => createStyles(colors, isSky, isRetro, fonts), [colors, isSky, isRetro, fonts]);
  const label = status?.name || 'Unknown';
  const dotColor = status?.color || colors.textMuted;

  return (
    <View
      style={styles.pill}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Status: ${label}`}
    >
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const createStyles = (colors, isSky, isRetro, fonts) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.xl,
      borderWidth: isSky ? 0 : isRetro ? 1.5 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.surface : colors.surface,
      alignSelf: 'flex-start',
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    label: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: fonts.medium ? '400' : '500',
      fontFamily: fonts.medium,
      color: colors.textSecondary,
    },
  });

export default StatusPill;
