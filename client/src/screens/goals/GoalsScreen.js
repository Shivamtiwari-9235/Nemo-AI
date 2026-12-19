import React, { useCallback, useEffect, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { listGoals, createGoal, updateGoal, deleteGoal } from '../../api/goalsApi';
import { getDashboardGoals } from '../../api/dashboardApi';
import { useTheme } from '../../theme/ThemeContext';
import NemoMascot from '../../components/nemo/NemoMascot';
import AppCard from '../../components/ui/AppCard';
import StateBanner from '../../components/ui/StateBanner';
import { formatDate, formatMoney } from '../../utils/formatters';

function normalizeGoalsList(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.goals)) return data.goals;
  return [];
}

function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const m = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(dateStr.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function isPositiveDecimal(str) {
  if (typeof str !== 'string') return false;
  const trimmed = str.trim();
  return /^\d{1,10}(\.\d{1,2})?$/.test(trimmed) && Number(trimmed) > 0;
}

function isNonNegativeDecimal(str) {
  if (typeof str !== 'string') return false;
  const trimmed = str.trim();
  return /^\d{1,10}(\.\d{1,2})?$/.test(trimmed) && Number(trimmed) >= 0;
}

function getGoalDisplayName(goal) {
  return (goal && (goal.title || goal.name)) || 'Untitled goal';
}

function getGoalDeadline(goal) {
  return goal && (goal.target_date || goal.deadline || null);
}

function isGoalMilestoneReached(goal) {
  if (!goal) return false;
  const status = typeof goal.status === 'string' ? goal.status.toLowerCase() : '';
  return status === 'completed' ||
    status === 'complete' ||
    (typeof goal.progress_percent === 'number' && goal.progress_percent >= 100) ||
    (typeof goal.current_amount === 'number' &&
      typeof goal.target_amount === 'number' &&
      goal.target_amount > 0 &&
      goal.current_amount >= goal.target_amount);
}

export default function GoalsScreen({ navigation }) {
  const { colors, radii, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [goals, setGoals] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create / Edit Modal
  const [formVisible, setFormVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formTarget, setFormTarget] = useState('');
  const [formCurrent, setFormCurrent] = useState('');
  const [formDeadline, setFormDeadline] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Update Saved Amount Modal (replaces current_amount directly via PATCH /api/goals/:id)
  const [contribGoal, setContribGoal] = useState(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribError, setContribError] = useState('');
  const [contributing, setContributing] = useState(false);

  const fetchAll = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const [rawGoals, dashGoals] = await Promise.all([
        listGoals().catch(() => null),
        getDashboardGoals().catch(() => null),
      ]);
      if (rawGoals === null && dashGoals === null) {
        setError('Unable to load goals. Check your connection and try again.');
      }
      const list = rawGoals !== null
        ? normalizeGoalsList(rawGoals)
        : normalizeGoalsList(dashGoals);
      setGoals(list);
      setSummary(dashGoals && typeof dashGoals === 'object' ? dashGoals : null);
    } catch (err) {
      setError(err && err.message ? err.message : 'Unable to load goals.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openCreateModal = () => {
    setEditingGoal(null);
    setFormTitle('');
    setFormTarget('');
    setFormCurrent('');
    setFormDeadline('');
    setFormError('');
    setFormVisible(true);
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);
    setFormTitle(getGoalDisplayName(goal) === 'Untitled goal' ? '' : getGoalDisplayName(goal));
    setFormTarget(
      goal && goal.target_amount !== undefined && goal.target_amount !== null
        ? String(goal.target_amount)
        : ''
    );
    setFormCurrent(
      goal && goal.current_amount !== undefined && goal.current_amount !== null
        ? String(goal.current_amount)
        : ''
    );
    const dl = getGoalDeadline(goal);
    setFormDeadline(dl ? String(dl) : '');
    setFormError('');
    setFormVisible(true);
  };

  const handleSaveGoal = async () => {
    if (saving) return;
    setFormError('');
    setNotice('');

    const title = formTitle.trim();
    if (!title) {
      setFormError('Enter a goal name.');
      return;
    }
    if (!isPositiveDecimal(formTarget)) {
      setFormError('Enter a positive target amount with up to 2 decimal places.');
      return;
    }
    const trimmedCurrent = formCurrent.trim();
    if (trimmedCurrent !== '' && !isNonNegativeDecimal(trimmedCurrent)) {
      setFormError('Saved amount must be 0 or greater with up to 2 decimal places.');
      return;
    }
    const trimmedDeadline = formDeadline.trim();
    if (trimmedDeadline && !isValidCalendarDate(trimmedDeadline)) {
      setFormError('Deadline must be a valid calendar date in YYYY-MM-DD format.');
      return;
    }

    const payload = {
      title,
      target_amount: formTarget.trim(),
    };
    if (trimmedCurrent !== '') {
      payload.current_amount = trimmedCurrent;
    }
    if (trimmedDeadline) {
      payload.target_date = trimmedDeadline;
    } else if (editingGoal && getGoalDeadline(editingGoal)) {
      payload.target_date = null;
    }

    setSaving(true);
    try {
      if (editingGoal && editingGoal.id) {
        await updateGoal(editingGoal.id, payload);
        setNotice('Goal updated.');
      } else {
        await createGoal(payload);
        setNotice('Goal created.');
      }
      setFormVisible(false);
      await fetchAll({ isRefresh: true });
    } catch (err) {
      setFormError(err && err.message ? err.message : 'Unable to save goal.');
    } finally {
      setSaving(false);
    }
  };

  const openContribModal = (goal) => {
    setContribGoal(goal);
    const existing =
      goal && goal.current_amount !== undefined && goal.current_amount !== null
        ? String(goal.current_amount)
        : '';
    setContribAmount(existing);
    setContribError('');
  };

  const handleUpdateSavedAmount = async () => {
    if (!contribGoal || !contribGoal.id || contributing) return;
    setContribError('');
    setNotice('');

    const trimmedAmount = contribAmount.trim();
    if (!isNonNegativeDecimal(trimmedAmount)) {
      setContribError('Enter the new total saved amount (0 or greater, up to 2 decimal places).');
      return;
    }

    setContributing(true);
    try {
      await updateGoal(contribGoal.id, { current_amount: trimmedAmount });
      setContribGoal(null);
      setNotice('Goal saved balance updated (no transaction or contribution history created).');
      await fetchAll({ isRefresh: true });
    } catch (err) {
      setContribError(err && err.message ? err.message : 'Unable to update saved amount.');
    } finally {
      setContributing(false);
    }
  };

  const confirmDeleteGoal = (goal) => {
    if (!goal || !goal.id) {
      setError('Goal identifier is missing; refresh and try again.');
      return;
    }
    Alert.alert(
      'Delete goal?',
      `Remove "${getGoalDisplayName(goal)}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setError('');
            setNotice('');
            try {
              await deleteGoal(goal.id);
              setNotice('Goal deleted.');
              await fetchAll({ isRefresh: true });
            } catch (err) {
              setError(err && err.message ? err.message : 'Unable to delete goal.');
            }
          },
        },
      ]
    );
  };

  const hasSummaryAggregates =
    summary &&
    (typeof summary.total_goals === 'number' ||
      summary.total_current_amount !== undefined ||
      summary.total_target_amount !== undefined ||
      summary.total_remaining_amount !== undefined ||
      typeof summary.overall_progress_percent === 'number');

  const hasCompletedMilestone =
    goals.some(isGoalMilestoneReached) ||
    (typeof (summary && summary.completed_count) === 'number' &&
      summary.completed_count > 0) ||
    (typeof (summary && summary.overall_progress_percent) === 'number' &&
      summary.overall_progress_percent >= 100);
  const mascotExpression = loading
    ? 'thinking'
    : hasCompletedMilestone
      ? 'celebrating'
      : goals.length === 0
        ? 'curious'
        : 'happy';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: spacing.screen,
          paddingHorizontal: spacing.screen,
          paddingBottom: tabBarHeight + insets.bottom + spacing.scrollBottom,
          gap: spacing.section,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchAll({ isRefresh: true })}
            tintColor={colors.accent}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <NemoMascot expression={mascotExpression} size="sm" float={false} />
            <View>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Goals</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                Track savings milestones
              </Text>
            </View>
          </View>
          <Pressable
            onPress={openCreateModal}
            style={[
              styles.createBtn,
              { backgroundColor: colors.accent, borderRadius: radii.pill },
            ]}
          >
            <Text style={[styles.createBtnText, { color: colors.onMint }]}>+ New Goal</Text>
          </Pressable>
        </View>

        {error ? (
          <StateBanner tone="error" message={error} actionLabel="Retry" onAction={() => fetchAll()} />
        ) : null}
        {notice ? <StateBanner tone="success" message={notice} /> : null}

        <Pressable
          onPress={() => navigation.navigate('Me', { openJourney: true })}
          style={[
            styles.journeyShortcut,
            { backgroundColor: colors.accentSoft, borderRadius: radii.md },
          ]}
          accessibilityRole="button"
        >
          <Feather name="map" size={18} color={colors.accent} />
          <View style={styles.journeyShortcutCopy}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>My Financial Journey</Text>
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>Continue setup at your pace</Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.accent} />
        </Pressable>

        {/* Backend-provided Overview */}
        {hasSummaryAggregates ? (
          <AppCard style={styles.overviewCard}>
            <View style={styles.overviewTop}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Overview</Text>
              {typeof summary.active_count === 'number' ? (
                <Text style={[styles.metaText, { color: colors.textMuted }]}>
                  {summary.active_count} active
                  {typeof summary.completed_count === 'number'
                    ? ` · ${summary.completed_count} completed`
                    : ''}
                </Text>
              ) : null}
            </View>

            {summary.total_current_amount !== undefined ? (
              <Text style={[styles.heroAmt, { color: colors.textPrimary }]}>
                {formatMoney(summary.total_current_amount)}
              </Text>
            ) : null}

            <View style={styles.overviewMetaRow}>
              {summary.total_target_amount !== undefined ? (
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                  Target: {formatMoney(summary.total_target_amount)}
                </Text>
              ) : null}
              {summary.total_remaining_amount !== undefined ? (
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                  Remaining: {formatMoney(summary.total_remaining_amount)}
                </Text>
              ) : null}
            </View>

            {typeof summary.overall_progress_percent === 'number' ? (
              <>
                <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: colors.accent,
                        width: `${Math.min(100, Math.max(0, summary.overall_progress_percent))}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.metaText, { color: colors.accent }]}>
                  {summary.overall_progress_percent}% overall progress
                </Text>
              </>
            ) : null}
          </AppCard>
        ) : null}

        {/* Goals List */}
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>Loading goals…</Text>
          </View>
        ) : goals.length === 0 ? (
          <AppCard style={styles.emptyCard}>
            <NemoMascot expression="curious" size={64} float />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>No savings goals yet</Text>
            <Text style={[styles.emptyCopy, { color: colors.textSecondary }]}>
              Create your first goal to keep track of targets alongside your verified cash flow.
            </Text>
            <Pressable
              onPress={openCreateModal}
              style={[styles.createBtn, { backgroundColor: colors.accent, borderRadius: radii.md }]}
            >
              <Text style={[styles.createBtnText, { color: colors.onMint }]}>Create Goal</Text>
            </Pressable>
          </AppCard>
        ) : (
          goals.map((goal, idx) => {
            const deadline = getGoalDeadline(goal);
            const hasProgress =
              typeof goal.progress_percent === 'number' &&
              Number.isFinite(goal.progress_percent);
            return (
              <AppCard
                key={goal.id || `goal-${idx}`}
                style={styles.goalCard}
              >
                <View style={styles.goalTop}>
                  <Text style={[styles.goalTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {getGoalDisplayName(goal)}
                  </Text>
                  {goal.status ? (
                    <View style={[styles.statusBadge, { backgroundColor: colors.accentSoft, borderRadius: radii.pill }]}>
                      <Text style={[styles.statusText, { color: colors.accent }]}>{goal.status}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.goalMetrics}>
                  {goal.current_amount !== undefined ? (
                    <Text style={[styles.metaText, { color: colors.textPrimary }]}>
                      Saved: {formatMoney(goal.current_amount)}
                    </Text>
                  ) : null}
                  {goal.target_amount !== undefined ? (
                    <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                      Target: {formatMoney(goal.target_amount)}
                    </Text>
                  ) : null}
                  {goal.remaining_amount !== undefined ? (
                    <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                      Remaining: {formatMoney(goal.remaining_amount)}
                    </Text>
                  ) : null}
                  {deadline ? (
                    <Text style={[styles.metaText, { color: colors.textMuted }]}>
                      Deadline: {formatDate(deadline)}
                    </Text>
                  ) : null}
                </View>

                {hasProgress ? (
                  <>
                    <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: colors.accent,
                            width: `${Math.min(100, Math.max(0, goal.progress_percent))}%`,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.metaText, { color: colors.accent }]}>
                      {goal.progress_percent}%
                    </Text>
                  </>
                ) : null}

                <View style={styles.goalActions}>
                  <Pressable
                    onPress={() => openContribModal(goal)}
                    style={[styles.smallBtn, { backgroundColor: colors.successSoft, borderRadius: radii.md }]}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.success }]}>Update Saved Amount</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openEditModal(goal)}
                    style={[styles.smallBtn, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.textPrimary }]}>Edit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeleteGoal(goal)}
                    style={[styles.smallBtn, { backgroundColor: colors.dangerSoft, borderRadius: radii.md }]}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.danger }]}>Delete</Text>
                  </Pressable>
                </View>
              </AppCard>
            );
          })
        )}
      </ScrollView>

      {/* Create / Edit Goal Modal */}
      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editingGoal ? 'Edit Goal' : 'New Savings Goal'}
            </Text>

            {formError ? <StateBanner tone="error" message={formError} /> : null}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Goal name</Text>
            <TextInput
              value={formTitle}
              onChangeText={setFormTitle}
              placeholder="e.g. Emergency Fund"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radii.md },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Target amount</Text>
            <TextInput
              value={formTarget}
              onChangeText={setFormTarget}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radii.md },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Current saved amount (optional)
            </Text>
            <TextInput
              value={formCurrent}
              onChangeText={setFormCurrent}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radii.md },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Deadline (optional, YYYY-MM-DD)
            </Text>
            <TextInput
              value={formDeadline}
              onChangeText={setFormDeadline}
              placeholder="2027-06-30"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radii.md },
              ]}
            />

            <View style={styles.modalActions}>
              <Pressable
                disabled={saving}
                onPress={() => setFormVisible(false)}
                style={[styles.modalBtn, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}
              >
                <Text style={[styles.smallBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={saving}
                onPress={handleSaveGoal}
                style={[styles.modalBtn, { backgroundColor: colors.accent, borderRadius: radii.md, opacity: saving ? 0.65 : 1 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.onMint} />
                ) : (
                  <Text style={[styles.createBtnText, { color: colors.onMint }]}>Save</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Contribution Modal */}
      <Modal
        visible={Boolean(contribGoal)}
        transparent
        animationType="slide"
        onRequestClose={() => setContribGoal(null)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Update Saved Amount · {contribGoal ? getGoalDisplayName(contribGoal) : ''}
            </Text>
            <Text style={[styles.metaText, { color: colors.textMuted }]}>
              Enter the new total saved balance. This updates the goal directly and does not create a transaction or contribution history.
            </Text>

            {contribError ? <StateBanner tone="error" message={contribError} /> : null}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>New total saved amount</Text>
            <TextInput
              value={contribAmount}
              onChangeText={setContribAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radii.md },
              ]}
            />

            <View style={styles.modalActions}>
              <Pressable
                disabled={contributing}
                onPress={() => setContribGoal(null)}
                style={[styles.modalBtn, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}
              >
                <Text style={[styles.smallBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={contributing}
                onPress={handleUpdateSavedAmount}
                style={[styles.modalBtn, { backgroundColor: colors.accent, borderRadius: radii.md, opacity: contributing ? 0.65 : 1 }]}
              >
                {contributing ? (
                  <ActivityIndicator size="small" color={colors.onMint} />
                ) : (
                  <Text style={[styles.createBtnText, { color: colors.onMint }]}>Save Amount</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    gap: 8,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  createBtn: { paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center' },
  createBtnText: { fontSize: 13, fontWeight: '700' },
  journeyShortcut: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  journeyShortcutCopy: { flex: 1, gap: 2 },
  overviewCard: { gap: 8 },
  overviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overviewMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  heroAmt: { fontSize: 28, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  metaText: { fontSize: 12 },
  progressTrack: { height: 7, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  centered: { paddingVertical: 32, alignItems: 'center', gap: 8 },
  emptyCard: { alignItems: 'center', gap: 10, paddingVertical: 28 },
  emptyCopy: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  goalCard: { gap: 8 },
  goalTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  goalTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  goalMetrics: { gap: 3 },
  goalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7 },
  smallBtnText: { fontSize: 12, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: { borderWidth: 1, padding: 18, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  modalBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
});
