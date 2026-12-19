import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';

const TONE_COLORS = {
  error: ['dangerSoft', 'danger'],
  success: ['successSoft', 'success'],
  warning: ['warningSoft', 'warning'],
};

export default function StateBanner({
  tone = 'warning',
  message,
  actionLabel,
  onAction,
}) {
  const { colors, radii } = useTheme();
  const [backgroundKey, textKey] = TONE_COLORS[tone] || TONE_COLORS.warning;

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: colors[backgroundKey],
          borderColor: colors[textKey],
          borderRadius: radii.md,
        },
      ]}
    >
      <Text style={[styles.message, { color: colors[textKey] }]}>{message}</Text>
      {actionLabel && typeof onAction === 'function' ? (
        <Pressable onPress={onAction} style={styles.action}>
          <Text style={[styles.actionText, { color: colors[textKey] }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
  },
  message: {
    flex: 1,
    fontSize: 13,
  },
  action: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
