import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, Plus, Trash2 } from 'lucide-react-native';
import {
  addCriteria,
  deleteCriteria,
  parseCriteria,
  toggleCriteria,
} from '../lib/markdownChecklist.js';
import {
  minTouchTarget,
  numericText,
  radii,
  spacing,
  useTheme,
} from '../lib/theme.js';

export function CriteriaList({ description, disabled = false, onChange }) {
  const { colors, isSky, isRetro, fonts } = useTheme();
  const styles = useMemo(() => createStyles(colors, isSky, isRetro, fonts), [colors, isSky, isRetro, fonts]);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);

  const parsed = parseCriteria(description || '');
  const items = Array.isArray(parsed?.items) ? parsed.items : [];
  const completedCount = items.filter((item) => item.checked).length;
  const isLocked = disabled || saving;

  async function commit(nextDescription) {
    if (typeof onChange !== 'function') return false;
    setSaving(true);
    try {
      const saved = await onChange(nextDescription);
      return Boolean(saved);
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(lineIndex) {
    if (isLocked) return;
    const nextDescription = toggleCriteria(description || '', lineIndex);
    await commit(nextDescription);
  }

  async function handleDelete(lineIndex) {
    if (isLocked) return;
    const nextDescription = deleteCriteria(description || '', lineIndex);
    await commit(nextDescription);
  }

  async function handleAdd() {
    if (isLocked) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    const nextDescription = addCriteria(description || '', trimmed);
    const saved = await commit(nextDescription);
    if (saved) {
      setDraft('');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.heading}>Acceptance criteria</Text>
        <Text style={[styles.count, numericText]}>
          {completedCount}/{items.length}
        </Text>
      </View>

      {items.length === 0 ? (
        <Text style={styles.empty}>No acceptance criteria yet</Text>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <View key={item.index} style={styles.row}>
              <Pressable
                onPress={() => handleToggle(item.index)}
                disabled={isLocked}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.checked, disabled: isLocked }}
                accessibilityLabel={item.text}
                style={({ pressed }) => [
                  styles.checkboxTarget,
                  pressed && !isLocked && styles.iconButtonPressed,
                ]}
              >
                <View
                  style={[
                    styles.checkboxBox,
                    item.checked && styles.checkboxBoxChecked,
                  ]}
                >
                  {item.checked ? (
                    <Check size={14} color={colors.onAccent} strokeWidth={2.25} />
                  ) : null}
                </View>
              </Pressable>

              <Pressable
                onPress={() => handleToggle(item.index)}
                disabled={isLocked}
                style={styles.textTarget}
              >
                <Text
                  style={[
                    styles.itemText,
                    item.checked && styles.itemTextChecked,
                  ]}
                >
                  {item.text}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleDelete(item.index)}
                disabled={isLocked}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.text}`}
                style={({ pressed }) => [
                  styles.deleteTarget,
                  pressed && !isLocked && styles.iconButtonPressed,
                ]}
              >
                <Trash2 size={16} color={colors.textMuted} strokeWidth={1.75} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={handleAdd}
          editable={!isLocked}
          placeholder="Add acceptance criterion"
          placeholderTextColor={colors.textMuted}
          returnKeyType="done"
          accessibilityLabel="New acceptance criterion"
          style={[styles.input, focused && styles.inputFocused]}
        />
        <Pressable
          onPress={handleAdd}
          disabled={isLocked || !draft.trim()}
          accessibilityRole="button"
          accessibilityLabel="Add criterion"
          style={({ pressed }) => [
            styles.addButton,
            (isLocked || !draft.trim()) && styles.addButtonDisabled,
            pressed && !isLocked && Boolean(draft.trim()) && styles.addButtonPressed,
          ]}
        >
          <Plus size={16} color={colors.textPrimary} strokeWidth={1.75} />
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors, isSky, isRetro, fonts) =>
  StyleSheet.create({
    container: {
      gap: spacing.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heading: {
      fontSize: isRetro ? 16 : 14,
      lineHeight: 20,
      fontWeight: fonts.heading ? '400' : isSky ? '700' : '500',
      fontFamily: fonts.heading,
      color: isRetro ? colors.accent : colors.textPrimary,
    },
    count: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.textMuted,
    },
    empty: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.body,
      color: colors.textMuted,
      paddingVertical: spacing.xs,
    },
    list: {
      borderRadius: isRetro ? 4 : isSky ? 20 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: minTouchTarget,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    checkboxTarget: {
      minWidth: minTouchTarget,
      minHeight: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxBox: {
      width: 20,
      height: 20,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: colors.textMuted,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxBoxChecked: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    textTarget: {
      flex: 1,
      minHeight: minTouchTarget,
      justifyContent: 'center',
      paddingVertical: spacing.sm,
    },
    itemText: {
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
      color: colors.textPrimary,
    },
    itemTextChecked: {
      color: colors.textMuted,
      textDecorationLine: 'line-through',
    },
    deleteTarget: {
      minWidth: minTouchTarget,
      minHeight: minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconButtonPressed: {
      backgroundColor: colors.surfaceHover,
    },
    addRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    input: {
      flex: 1,
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: colors.surface,
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
      fontFamily: fonts.body,
    },
    inputFocused: {
      borderWidth: 1,
      borderColor: colors.accent,
    },
    addButton: {
      minHeight: minTouchTarget,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: isRetro ? 4 : isSky ? 9999 : radii.lg,
      borderWidth: isRetro ? 2 : isSky ? 0 : 1,
      borderRightWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderBottomWidth: isRetro ? 4 : isSky ? 0 : 1,
      borderColor: isRetro ? colors.ink : colors.border,
      backgroundColor: isRetro || isSky ? colors.accentFill : colors.surfaceHover,
    },
    addButtonPressed: {
      backgroundColor: colors.surfaceActive,
    },
    addButtonDisabled: {
      opacity: 0.5,
    },
    addButtonText: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: fonts.semibold ? '400' : '500',
      fontFamily: isRetro ? fonts.heading : fonts.semibold,
      color: isRetro || isSky ? colors.onAccent : colors.textPrimary,
    },
  });

export default CriteriaList;
