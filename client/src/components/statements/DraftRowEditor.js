import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import AppCard from '../ui/AppCard';
import { formatMoney } from '../../utils/formatters';

const ALLOWED_TYPES = ['income', 'expense'];
const ALLOWED_CATEGORIES = [
  'housing',
  'groceries',
  'transportation',
  'utilities',
  'shopping',
  'entertainment',
  'subscriptions',
  'healthcare',
  'salary',
  'business',
  'freelance',
  'investments',
  'allowance',
  'other',
];

export default function DraftRowEditor({
  row,
  rowKey,
  editable = true,
  onChangeRow,
}) {
  const { colors, radii } = useTheme();
  const hasExplicitRowIndex =
    row && row.row_index !== undefined && row.row_index !== null;
  const effectiveKey = rowKey || (hasExplicitRowIndex ? `idx-${row.row_index}` : 'row-unknown');
  const excluded = Boolean(row && row.excluded);

  const patchField = (field, value) => {
    if (!editable || typeof onChangeRow !== 'function') return;
    onChangeRow(effectiveKey, { [field]: value });
  };

  return (
    <AppCard
      style={[
        styles.rowCard,
        excluded && { opacity: 0.6, backgroundColor: colors.surfaceSubtle },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.indexLabel, { color: colors.textSecondary }]}>
          {hasExplicitRowIndex ? `Draft #${row.row_index}` : 'Draft row (index pending)'}
        </Text>
        {editable ? (
          <Pressable
            onPress={() => patchField('excluded', !excluded)}
            style={[
              styles.excludeBtn,
              {
                backgroundColor: excluded ? colors.warningSoft : colors.surfaceSubtle,
                borderColor: excluded ? colors.warning : colors.border,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text
              style={[
                styles.excludeText,
                { color: excluded ? colors.warning : colors.textSecondary },
              ]}
            >
              {excluded ? 'Excluded' : 'Include'}
            </Text>
          </Pressable>
        ) : row && row.excluded !== undefined ? (
          <Text style={[styles.metaNote, { color: colors.textMuted }]}>
            {excluded ? 'Excluded' : 'Included'}
          </Text>
        ) : null}
      </View>

      {row && row.duplicate_candidate ? (
        <Text style={[styles.warningNote, { color: colors.warning }]}>
          Possible duplicate candidate flagged by parser
        </Text>
      ) : null}

      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Description</Text>
      <TextInput
        value={row && row.description !== undefined && row.description !== null ? String(row.description) : ''}
        onChangeText={(val) => patchField('description', val)}
        editable={editable && !excluded}
        placeholder="Extracted description"
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          {
            color: colors.textPrimary,
            borderColor: colors.border,
            backgroundColor: colors.background,
            borderRadius: radii.md,
          },
        ]}
      />

      <View style={styles.pairRow}>
        <View style={styles.halfCol}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Date (YYYY-MM-DD)</Text>
          <TextInput
            value={row && row.transaction_date ? String(row.transaction_date) : ''}
            onChangeText={(val) => patchField('transaction_date', val)}
            editable={editable && !excluded}
            placeholder="Missing date"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
                borderRadius: radii.md,
              },
            ]}
          />
        </View>
        <View style={styles.halfCol}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Amount</Text>
          <TextInput
            value={row && row.amount !== undefined && row.amount !== null ? String(row.amount) : ''}
            onChangeText={(val) => patchField('amount', val)}
            editable={editable && !excluded}
            keyboardType="decimal-pad"
            placeholder="Missing amount"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
                borderRadius: radii.md,
              },
            ]}
          />
        </View>
      </View>

      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
      <View style={styles.chipsRow}>
        {ALLOWED_TYPES.map((t) => {
          const active = row && row.type === t;
          return (
            <Pressable
              key={t}
              disabled={!editable || excluded}
              onPress={() => patchField('type', t)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                  borderColor: active ? colors.accent : colors.border,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? colors.onMint : colors.textSecondary }]}>
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
      <View style={styles.chipsRow}>
        {ALLOWED_CATEGORIES.map((cat) => {
          const active = row && row.category === cat;
          return (
            <Pressable
              key={cat}
              disabled={!editable || excluded}
              onPress={() => patchField('category', cat)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                  borderColor: active ? colors.accent : colors.border,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? colors.onMint : colors.textSecondary }]}>
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {row && row.amount !== undefined && row.amount !== null && row.amount !== '' ? (
        <Text style={[styles.metaNote, { color: colors.textMuted }]}>
          Draft preview: {formatMoney(row.amount)}
        </Text>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  rowCard: { gap: 8 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  indexLabel: { fontSize: 12, fontWeight: '700' },
  excludeBtn: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  excludeText: { fontSize: 11, fontWeight: '700' },
  warningNote: { fontSize: 11, fontWeight: '600' },
  fieldLabel: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  input: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  pairRow: { flexDirection: 'row', gap: 8 },
  halfCol: { flex: 1 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, paddingHorizontal: 9, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  metaNote: { fontSize: 11 },
});
