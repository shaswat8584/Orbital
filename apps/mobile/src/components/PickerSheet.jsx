import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Search, X } from 'lucide-react-native';
import { minTouchTarget, radii, spacing, useTheme } from '../lib/theme.js';

export function PickerSheet({
  visible,
  title,
  options = [],
  value,
  multiple = false,
  onCommit,
  onClose,
  allowClear = false,
  clearLabel = 'None',
  searchable = false,
  searchPlaceholder = 'Search',
}) {
  const { colors, isSky, isRetro, fonts } = useTheme();
  const styles = useMemo(() => createStyles(colors, isSky, isRetro, fonts), [colors, isSky, isRetro, fonts]);
  const [draft, setDraft] = useState(() =>
    Array.isArray(value) ? [...value] : []
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible && multiple) {
      setDraft(Array.isArray(value) ? [...value] : []);
    }
    if (!visible) {
      setQuery('');
    }
  }, [visible, multiple, value]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const needle = query.trim().toLowerCase();
    return options.filter((opt) => {
      const label = String(opt?.label || '').toLowerCase();
      const subtitle = String(opt?.subtitle || '').toLowerCase();
      return label.includes(needle) || subtitle.includes(needle);
    });
  }, [options, query, searchable]);

  function handleDismiss() {
    if (typeof onClose === 'function') {
      onClose();
    }
  }

  function handleSelect(optionValue) {
    if (multiple) {
      setDraft((prev) =>
        prev.includes(optionValue)
          ? prev.filter((item) => item !== optionValue)
          : [...prev, optionValue]
      );
      return;
    }

    if (typeof onCommit === 'function') {
      onCommit(optionValue);
    }
    handleDismiss();
  }

  function handleClear() {
    if (multiple) {
      setDraft([]);
      return;
    }

    if (typeof onCommit === 'function') {
      onCommit(null);
    }
    handleDismiss();
  }

  function handleApply() {
    if (typeof onCommit === 'function') {
      onCommit(draft);
    }
    handleDismiss();
  }

  const isClearSelected = multiple
    ? draft.length === 0
    : value === null || value === undefined;

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      onRequestClose={handleDismiss}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={handleDismiss}
          accessibilityRole="button"
          accessibilityLabel="Close picker"
        />

        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Pressable
              onPress={handleDismiss}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.rowPressed,
              ]}
            >
              <X size={18} color={colors.textSecondary} strokeWidth={1.75} />
            </Pressable>
          </View>

          {searchable ? (
            <View style={styles.searchWrap}>
              <View style={styles.searchBox}>
                <Search size={15} color={colors.textMuted} strokeWidth={1.75} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={searchPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.searchInput}
                />
                {query.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setQuery('')}
                    hitSlop={8}
                  >
                    <X size={15} color={colors.textMuted} strokeWidth={1.75} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          <ScrollView style={styles.list} bounces={false} keyboardShouldPersistTaps="handled">
            {allowClear ? (
              <Pressable
                onPress={handleClear}
                accessibilityRole="button"
                accessibilityState={{ selected: isClearSelected }}
                accessibilityLabel={clearLabel}
                style={({ pressed }) => [
                  styles.row,
                  isClearSelected && styles.rowSelected,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.rowTextWrap}>
                  <Text style={styles.clearLabel}>{clearLabel}</Text>
                </View>
                {isClearSelected ? (
                  <Check size={16} color={colors.textPrimary} strokeWidth={2} />
                ) : null}
              </Pressable>
            ) : null}

            {filteredOptions.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={styles.rowSubtitle}>No matches</Text>
              </View>
            ) : filteredOptions.map((option) => {
              const selected = multiple
                ? draft.includes(option.value)
                : value === option.value;
              const isDisabled = Boolean(option.disabled);

              return (
                <Pressable
                  key={String(option.value)}
                  onPress={() => handleSelect(option.value)}
                  disabled={isDisabled}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: isDisabled }}
                  accessibilityLabel={option.label}
                  style={({ pressed }) => [
                    styles.row,
                    selected && styles.rowSelected,
                    pressed && !isDisabled && styles.rowPressed,
                    isDisabled && styles.rowDisabled,
                  ]}
                >
                  {option.color ? (
                    <View
                      style={[
                        styles.colorDot,
                        { backgroundColor: option.color },
                      ]}
                    />
                  ) : null}

                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowLabel} numberOfLines={1}>
                      {option.label}
                    </Text>
                    {option.subtitle ? (
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {option.subtitle}
                      </Text>
                    ) : null}
                  </View>

                  {selected ? (
                    <Check size={16} color={colors.textPrimary} strokeWidth={2} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          {multiple ? (
            <View style={styles.footer}>
              <Pressable
                onPress={handleDismiss}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                style={({ pressed }) => [
                  styles.footerButton,
                  pressed && styles.rowPressed,
                ]}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleApply}
                accessibilityRole="button"
                accessibilityLabel="Apply"
                style={({ pressed }) => [
                  styles.footerButton,
                  styles.applyButton,
                  pressed && styles.applyButtonPressed,
                ]}
              >
                <Text style={styles.applyText}>Apply</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors, isSky, isRetro, fonts) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    sheet: {
      maxHeight: '80%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: isRetro ? 4 : isSky ? 24 : radii.xl,
      borderTopRightRadius: isRetro ? 4 : isSky ? 24 : radii.xl,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderBottomWidth: 0,
      borderColor: isRetro ? colors.ink : colors.border,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: spacing.lg,
      paddingRight: spacing.xs,
      minHeight: minTouchTarget + spacing.sm,
      borderBottomWidth: isRetro ? 2 : 1,
      borderBottomColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isRetro ? colors.headerBg : colors.surface,
    },
    title: {
      flex: 1,
      fontSize: 16,
      lineHeight: 22,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '500',
      fontFamily: fonts.heading,
      color: colors.textPrimary,
    },
    closeButton: {
      minWidth: minTouchTarget,
      minHeight: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radii.md,
    },
    list: {
      flexGrow: 0,
    },
    searchWrap: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderBottomWidth: isRetro ? 2 : 1,
      borderBottomColor: isRetro ? colors.ink : colors.border,
      backgroundColor: colors.surface,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 40,
      paddingHorizontal: spacing.md,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isSky ? colors.tints?.inner || colors.background : colors.background,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      fontFamily: fonts.body,
      paddingVertical: spacing.xs,
    },
    emptyRow: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.lg,
      alignItems: 'center',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    rowSelected: {
      backgroundColor: colors.surfaceActive,
    },
    rowPressed: {
      backgroundColor: colors.surfaceHover,
    },
    rowDisabled: {
      opacity: 0.45,
    },
    colorDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    rowTextWrap: {
      flex: 1,
      gap: 2,
    },
    rowLabel: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: fonts.semibold,
      color: colors.textPrimary,
    },
    clearLabel: {
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
      color: colors.textSecondary,
    },
    rowSubtitle: {
      fontSize: 12,
      lineHeight: 16,
      fontFamily: fonts.body,
      color: colors.textMuted,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      padding: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    footerButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isSky ? colors.tints?.inner || colors.surfaceHover : colors.surfaceHover,
    },
    cancelText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: colors.textSecondary,
    },
    applyButton: {
      backgroundColor: isRetro || isSky ? colors.accentFill : colors.accent,
      borderColor: isRetro ? colors.ink : isSky ? colors.accentFill : colors.accent,
    },
    applyButtonPressed: {
      backgroundColor: colors.accentHover,
      borderColor: colors.accentHover,
    },
    applyText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : isSky ? '600' : '500',
      fontFamily: fonts.semibold,
      color: colors.onAccent,
    },
  });

export default PickerSheet;
