import React from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { TYPOGRAPHY } from '../../theme/tokens';

const BASIS_INFO = {
  estimated: {
    label: 'Est.',
    message: 'Estimated figures use saved assumptions and may differ from actual transactions.',
  },
  calculated: {
    label: 'Calculated',
    message: 'Calculated figures are derived by the backend from the displayed income and expenses.',
  },
};

export default function BasisBadge({ basis, value }) {
  const { colors, radii, spacing } = useTheme();
  const info = BASIS_INFO[basis];
  const numericValue = typeof value === 'string' ? Number(value) : value;
  const isZero = numericValue === 0 || (typeof numericValue === 'number' &&
    Number.isFinite(numericValue) && numericValue === 0);

  if (!info || basis === 'none' || value === null || value === undefined || isZero) {
    return null;
  }

  const tone = basis === 'estimated' ? colors.estimate : colors.accent;

  return (
    <Pressable
      onPress={() => Alert.alert(info.label, info.message)}
      accessibilityRole="button"
      accessibilityLabel={`${info.label} basis information`}
      style={[
        styles.badge,
        {
          backgroundColor: colors.surfaceSubtle,
          borderRadius: radii.pill,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      <Text style={[styles.label, { color: tone }]}>
        {info.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '700',
  },
});
