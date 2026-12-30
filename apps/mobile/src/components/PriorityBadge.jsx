import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AlertOctagon,
  Minus,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from 'lucide-react-native';
import { PRIORITY_META } from '../lib/issues.js';
import { radii, spacing, useTheme } from '../lib/theme.js';

function getIcon(priority) {
  switch (priority) {
    case 'urgent':
      return AlertOctagon;
    case 'high':
      return SignalHigh;
    case 'medium':
      return SignalMedium;
    case 'low':
      return SignalLow;
    default:
      return Minus;
  }
}

function getColor(priority, variant, colors) {
  switch (variant) {
    case 'danger':
    case 'error':
      return colors.danger;
    case 'warning':
      return colors.warning;
    case 'accent':
      return colors.accent;
    case 'success':
      return colors.success;
    default:
      break;
  }

  switch (priority) {
    case 'urgent':
      return colors.danger;
    case 'high':
      return colors.warning;
    case 'medium':
      return colors.textSecondary;
    case 'low':
      return colors.textMuted;
    default:
      return colors.textMuted;
  }
}

export function PriorityBadge({ priority }) {
  const { colors, fonts } = useTheme();
  const styles = useMemo(() => createStyles(fonts), [fonts]);
  const key = priority && PRIORITY_META[priority] ? priority : 'none';
  const meta = PRIORITY_META[key] || PRIORITY_META.none;
  const color = getColor(key, meta.variant, colors);
  const Icon = getIcon(key);

  return (
    <View
      style={styles.badge}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Priority: ${meta.label}`}
    >
      <Icon size={14} color={color} strokeWidth={1.75} />
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {meta.label}
      </Text>
    </View>
  );
}

const createStyles = (fonts) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.md,
      alignSelf: 'flex-start',
    },
    label: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: fonts.medium ? '400' : '500',
      fontFamily: fonts.medium,
    },
  });

export default PriorityBadge;
