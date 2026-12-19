import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect } from '@react-navigation/native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDashboard } from '../../api/dashboardApi';
import { useAuth } from '../../auth/AuthContext';
import BasisBadge from '../../components/ui/BasisBadge';
import NemoMascot from '../../components/nemo/NemoMascot';
import StateBanner from '../../components/ui/StateBanner';
import { useTheme } from '../../theme/ThemeContext';
import { DEEP_SEA_TOKENS, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import {
  getSetupTasks,
  hasNoActualTransactions,
  SETUP_TASKS,
} from './homeDashboardHelpers';
import {
  formatDate,
  formatHiddenBalance,
  formatMoneyAccessibility,
  formatMonth,
} from '../../utils/formatters';
import { getFirstName, getTimeGreeting } from '../../utils/greeting';

function getTopExpenseCategories(expenses) {
  const rows = expenses && expenses.by_category;
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((row) => row && typeof row.actual_record_count === 'number' && row.actual_record_count > 0)
    .slice()
    .sort((left, right) => {
      const leftShare = typeof left.share_of_actual_percent === 'number'
        ? left.share_of_actual_percent
        : -1;
      const rightShare = typeof right.share_of_actual_percent === 'number'
        ? right.share_of_actual_percent
        : -1;
      if (leftShare > rightShare) return -1;
      if (leftShare < rightShare) return 1;
      return 0;
    })
    .slice(0, 5);
}

function shouldShowBudgetEntry(entry) {
  return entry.is_over_budget === true ||
    (typeof entry.utilization_percent === 'number' && entry.utilization_percent >= 80);
}

function getBudgetWarnings(budgets) {
  if (!budgets || typeof budgets !== 'object') return [];
  const warnings = [];

  if (budgets.overall && shouldShowBudgetEntry(budgets.overall)) {
    warnings.push({ key: 'overall', label: 'Overall budget', entry: budgets.overall });
  }

  if (Array.isArray(budgets.categories)) {
    budgets.categories.forEach((entry) => {
      if (entry && shouldShowBudgetEntry(entry)) {
        warnings.push({
          key: entry.id || entry.category,
          label: entry.category,
          entry,
        });
      }
    });
  }

  return warnings;
}

export default function HomeScreen({ navigation }) {
  const { colors, spacing, radii } = useTheme();
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [hideBalance, setHideBalance] = useState(false);
  const [balancePreferenceLoaded, setBalancePreferenceLoaded] = useState(false);
  const [balancePreferenceError, setBalancePreferenceError] = useState('');
  const [localTime, setLocalTime] = useState(() => new Date());
  const isMountedRef = useRef(true);
  const hasLoadedRef = useRef(false);
  const requestInFlightRef = useRef(false);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync('nemo.hideBalance')
      .then((value) => {
        if (active) setHideBalance(value === 'true');
      })
      .catch(() => {
        if (active) {
          setBalancePreferenceError('Unable to load saved balance visibility setting.');
        }
      })
      .finally(() => {
        if (active) setBalancePreferenceLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setLocalTime(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadDashboard = useCallback(async ({ isRefresh = false } = {}) => {
    if (requestInFlightRef.current) return;
    requestInFlightRef.current = true;

    if (isMountedRef.current) {
      if (isRefresh) setRefreshing(true);
      else if (!hasLoadedRef.current) setLoading(true);
      setError('');
    }

    try {
      const data = await getDashboard();
      if (!isMountedRef.current) return;
      hasLoadedRef.current = true;
      setDashboard(data);
    } catch (requestError) {
      if (isMountedRef.current) {
        setError(
          requestError && requestError.message
            ? requestError.message
            : 'Unable to load your dashboard right now.'
        );
      }
    } finally {
      requestInFlightRef.current = false;
      if (isMountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard])
  );

  const income = dashboard && dashboard.monthly_income;
  const expenses = dashboard && dashboard.monthly_expenses;
  const derived = dashboard && dashboard.derived_metrics;
  const commitments = dashboard && dashboard.recurring_commitments;
  const budgets = dashboard && dashboard.budgets;
  const goals = dashboard && dashboard.savings_goals;
  const dataGaps = Array.isArray(dashboard && dashboard.data_gaps)
    ? dashboard.data_gaps
    : [];
  const setupTasks = useMemo(() => getSetupTasks(dataGaps), [dataGaps]);
  const expenseCategories = useMemo(() => getTopExpenseCategories(expenses), [expenses]);
  const budgetWarnings = useMemo(() => getBudgetWarnings(budgets), [budgets]);
  const recentTransactions = Array.isArray(dashboard && dashboard.recent_transactions)
    ? dashboard.recent_transactions.slice(0, 5)
    : [];

  const maskOrFormat = useCallback(
    (value) => formatHiddenBalance(value, hideBalance || !balancePreferenceLoaded),
    [hideBalance, balancePreferenceLoaded]
  );

  const noActualTransactions = hasNoActualTransactions(dataGaps);
  const zeroDataState = Boolean(
    dashboard &&
    income &&
    expenses &&
    income.actual &&
    expenses.actual &&
    income.actual.total === 0 &&
    expenses.actual.total === 0 &&
    noActualTransactions
  );
  const heroMascotExpression = budgetWarnings.length > 0
    ? 'concerned'
    : zeroDataState
      ? 'curious'
      : 'happy';
  const hasEstimateBaseline =
    (income &&
      income.estimated &&
      typeof income.estimated.monthly_baseline === 'number' &&
      income.estimated.monthly_baseline > 0) ||
    (expenses &&
      expenses.estimated &&
      typeof expenses.estimated.monthly_baseline === 'number' &&
      expenses.estimated.monthly_baseline > 0);
  const setupDoneCount = SETUP_TASKS.length - setupTasks.length;
  const firstName = getFirstName(
    (profile && profile.full_name) || (user && user.full_name)
  );
  const greeting = `${getTimeGreeting(localTime)}${firstName ? `, ${firstName}` : ''}`;

  const toggleBalanceVisibility = async () => {
    const nextHidden = !hideBalance;
    setHideBalance(nextHidden);
    setBalancePreferenceError('');
    try {
      await SecureStore.setItemAsync('nemo.hideBalance', String(nextHidden));
    } catch (_error) {
      setBalancePreferenceError('Unable to save balance visibility setting.');
    }
  };

  const navigateToMoney = (params) => navigation.navigate('Money', params);
  const navigateToTask = (task) => {
    if (task.tab === 'Money') {
      navigateToMoney(task.params);
      return;
    }
    navigation.navigate(task.tab);
  };

  if (loading && !dashboard) {
    return (
      <SafeAreaView
        style={[styles.centered, { backgroundColor: colors.background }]}
        edges={['top']}
      >
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Loading your dashboard…
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: spacing.md,
            paddingHorizontal: spacing.screen,
            paddingBottom: tabBarHeight + insets.bottom + spacing.scrollBottom + 64,
            gap: spacing.section,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboard({ isRefresh: true })}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.headerRow}>
          <NemoMascot expression="neutral" size="sm" float={false} style={styles.headerAvatar} />
          <Text
            style={[styles.greeting, { color: colors.textPrimary }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {greeting}
          </Text>
          <Pressable
            disabled={!balancePreferenceLoaded}
            onPress={toggleBalanceVisibility}
            style={[
              styles.visibilityButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.pill,
                opacity: balancePreferenceLoaded ? 1 : 0.55,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={hideBalance ? 'Show balances' : 'Hide balances'}
            accessibilityState={{ disabled: !balancePreferenceLoaded }}
          >
            <Feather
              name={hideBalance ? 'eye' : 'eye-off'}
              size={20}
              color={colors.accent}
            />
          </Pressable>
        </View>

        {balancePreferenceError ? (
          <StateBanner tone="error" message={balancePreferenceError} />
        ) : null}
        {error ? (
          <StateBanner
            tone="error"
            message={error}
            actionLabel="Retry"
            onAction={() => loadDashboard()}
          />
        ) : null}

        {dashboard && !error ? (
          <LinearGradient
            colors={[DEEP_SEA_TOKENS.heroFrom, DEEP_SEA_TOKENS.heroTo]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.hero, { borderRadius: radii.lg }]}
          >
            <NemoMascot
              expression={heroMascotExpression}
              size={96}
              style={styles.heroMascot}
            />

            {zeroDataState ? (
              <View style={styles.zeroHeroContent}>
                <Text style={[styles.heroEyebrow, { color: colors.mint }]}>
                  {formatMonth(dashboard.month_year).toLocaleUpperCase()}
                </Text>
                <Text style={[styles.zeroHeroTitle, { color: colors.textPrimary }]}>
                  Let&apos;s set up your month
                </Text>
                <Text style={[styles.heroSubtext, { color: colors.textSecondary }]}>
                  Add your income and Nemo will show what&apos;s left to spend.
                </Text>
                <View style={styles.heroActions}>
                  <Pressable
                    onPress={() => navigateToMoney({ addTransaction: 'income' })}
                    style={[
                      styles.primaryAction,
                      { backgroundColor: colors.mint, borderRadius: radii.pill },
                    ]}
                  >
                    <Text style={[styles.primaryActionText, { color: colors.onMint }]}>
                      Add income
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => navigateToMoney({ addTransaction: 'expense' })}
                    style={[
                      styles.ghostAction,
                      { borderColor: colors.textSecondary, borderRadius: radii.pill },
                    ]}
                  >
                    <Text style={[styles.ghostActionText, { color: colors.textPrimary }]}>
                      Add an expense
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.dataHeroContent}>
                <View style={styles.heroEyebrowRow}>
                  <Text style={[styles.heroEyebrow, { color: colors.mint }]}>
                    NET THIS MONTH
                  </Text>
                  <BasisBadge
                    basis={derived && derived.basis}
                    value={derived && derived.net_actual_cash_flow}
                  />
                </View>
                <Text
                  style={[styles.heroAmount, { color: colors.textPrimary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  accessibilityLabel={
                    hideBalance || !balancePreferenceLoaded
                      ? 'Balance hidden'
                      : formatMoneyAccessibility(derived && derived.net_actual_cash_flow)
                  }
                >
                  {maskOrFormat(derived && derived.net_actual_cash_flow)}
                </Text>
                <View style={[styles.heroTotals, { borderTopColor: colors.line }]}>
                  <View style={styles.heroTotalColumn}>
                    <Text style={[styles.heroTotalValue, { color: colors.textPrimary }]}>
                      {maskOrFormat(income && income.actual && income.actual.total)}
                    </Text>
                    <Text style={[styles.heroTotalLabel, { color: colors.textSecondary }]}>
                      income
                    </Text>
                  </View>
                  <View style={[styles.heroDivider, { backgroundColor: colors.line }]} />
                  <View style={styles.heroTotalColumn}>
                    <Text style={[styles.heroTotalValue, { color: colors.textPrimary }]}>
                      {maskOrFormat(expenses && expenses.actual && expenses.actual.total)}
                    </Text>
                    <Text style={[styles.heroTotalLabel, { color: colors.textSecondary }]}>
                      expenses
                    </Text>
                  </View>
                </View>
                {hasEstimateBaseline ? (
                  <Text style={[styles.estimateLine, { color: colors.estimate }]}>
                    Est. net {maskOrFormat(derived && derived.estimated_net_cash_flow)}
                  </Text>
                ) : null}
              </View>
            )}
          </LinearGradient>
        ) : null}

        {setupTasks.length > 0 ? (
          <View
            style={[
              styles.sectionSurface,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                padding: spacing.md,
              },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Let&apos;s set up your month
              </Text>
              <Text style={[styles.progressCount, { color: colors.textSecondary }]}>
                {setupDoneCount} of {SETUP_TASKS.length} done
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: colors.mint,
                    borderRadius: radii.pill,
                    width: `${(setupDoneCount / SETUP_TASKS.length) * 100}%`,
                  },
                ]}
              />
            </View>
            {setupTasks.map((task, index) => (
              <Pressable
                key={task.key}
                onPress={() => navigateToTask(task)}
                style={[
                  styles.setupRow,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.line,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[styles.setupLabel, { color: colors.textPrimary }]}>
                  {task.label}
                </Text>
                <Feather name="chevron-right" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {budgetWarnings.length > 0 ? (
          <View
            style={[
              styles.sectionSurface,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Needs attention
            </Text>
            {budgetWarnings.map((warning, index) => {
              const overBudget = warning.entry.is_over_budget === true;
              const tone = overBudget ? colors.negative : colors.caution;
              return (
                <View
                  key={warning.key}
                  style={[
                    styles.warningRow,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.line,
                    },
                  ]}
                >
                  <Feather name="alert-circle" size={18} color={tone} />
                  <View style={styles.warningCopy}>
                    <Text style={[styles.warningTitle, { color: colors.textPrimary }]}>
                      {warning.label}
                    </Text>
                    <Text style={[styles.warningDetail, { color: tone }]}>
                      Remaining {maskOrFormat(warning.entry.remaining_amount)}
                      {typeof warning.entry.utilization_percent === 'number'
                        ? ` · ${warning.entry.utilization_percent}% used`
                        : ''}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {commitments && commitments.monthly_total !== undefined ? (
          <View
            style={[
              styles.sectionSurface,
              styles.commitmentRow,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                padding: spacing.md,
              },
            ]}
          >
            <View style={styles.commitmentCopy}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                Monthly commitments
              </Text>
              <Text style={[styles.rowValue, { color: colors.textPrimary }]}>
                {maskOrFormat(commitments.monthly_total)}
              </Text>
              <Text style={[styles.rowSubtext, { color: colors.textSecondary }]}>
                Shown for reference · not subtracted from this month&apos;s net
              </Text>
            </View>
            <BasisBadge basis={commitments.basis} value={commitments.monthly_total} />
          </View>
        ) : null}

        {goals ? (
          <Pressable
            onPress={() => navigation.navigate('Goals')}
            style={[
              styles.sectionSurface,
              styles.goalSummary,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                padding: spacing.md,
              },
            ]}
            accessibilityRole="button"
          >
            <View style={styles.goalCopy}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Savings goals
              </Text>
              {goals.total_goals === 0 ? (
                <Text style={[styles.rowSubtext, { color: colors.textSecondary }]}>
                  Create your first goal →
                </Text>
              ) : (
                <>
                  <Text style={[styles.rowValue, { color: colors.textPrimary }]}>
                    {maskOrFormat(goals.total_current_amount)} / {maskOrFormat(goals.total_target_amount)}
                  </Text>
                  {typeof goals.overall_progress_percent === 'number' ? (
                    <Text style={[styles.rowSubtext, { color: colors.textSecondary }]}>
                      {goals.overall_progress_percent}% overall progress
                    </Text>
                  ) : null}
                </>
              )}
            </View>
            <Feather name="chevron-right" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}

        {dashboard && !error ? (
          <View
            style={[
              styles.sectionSurface,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Money Flow
            </Text>
            <View style={styles.flowStrip}>
              {[
                { label: 'Income', value: income && income.actual && income.actual.total },
                { label: 'Expenses', value: expenses && expenses.actual && expenses.actual.total },
                { label: 'Remaining', value: derived && derived.net_actual_cash_flow },
              ].map((item, index) => (
                <React.Fragment key={item.label}>
                  {index > 0 ? (
                    <Feather name="arrow-right" size={14} color={colors.textMuted} />
                  ) : null}
                  <View style={styles.flowItem}>
                    <Text style={[styles.flowLabel, { color: colors.textSecondary }]}>{item.label}</Text>
                    <Text
                      style={[styles.flowValue, { color: colors.textPrimary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {maskOrFormat(item.value)}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
            <Text style={[styles.breakdownHeading, { color: colors.textPrimary }]}>
              Spending by category
            </Text>
            {expenseCategories.length === 0 ? (
              <View style={styles.emptyBreakdown}>
                <Text style={[styles.rowSubtext, { color: colors.textSecondary }]}>
                  No spending transactions yet. Add an expense to see your breakdown.
                </Text>
                <Pressable
                  onPress={() => navigateToMoney({ addTransaction: 'expense' })}
                  style={[
                    styles.smallAction,
                    { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill },
                  ]}
                >
                  <Text style={[styles.smallActionText, { color: colors.textPrimary }]}>Add expense</Text>
                </Pressable>
              </View>
            ) : expenseCategories.map((item, index) => (
                <View
                  key={item.category}
                  style={[
                    styles.categoryRow,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.line,
                    },
                  ]}
                >
                  <View style={styles.categoryHeader}>
                    <Text style={[styles.categoryName, { color: colors.textPrimary }]}>
                      {item.category}
                    </Text>
                    <Text style={[styles.categoryAmount, { color: colors.textPrimary }]}>
                      {maskOrFormat(item.actual_total)}
                    </Text>
                  </View>
                  {typeof item.share_of_actual_percent === 'number' ? (
                    <>
                      <View
                        style={[
                          styles.categoryTrack,
                          { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill },
                        ]}
                      >
                        <View
                          style={[
                            styles.categoryFill,
                            {
                              backgroundColor: colors.mint,
                              borderRadius: radii.pill,
                              width: `${Math.min(100, Math.max(0, item.share_of_actual_percent))}%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.categoryShare, { color: colors.textSecondary }]}>
                        {item.share_of_actual_percent}% of actual expenses
                      </Text>
                    </>
                  ) : null}
                </View>
              ))}
          </View>
        ) : null}

        <View
          style={[
            styles.sectionSurface,
            {
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Recent transactions
          </Text>
          {recentTransactions.length === 0 ? (
            <View style={styles.emptyTransactions}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                No transactions yet
              </Text>
              <View style={styles.emptyActions}>
                <Pressable
                  onPress={() => navigateToMoney({ addTransaction: 'expense' })}
                  style={[
                    styles.smallAction,
                    { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill },
                  ]}
                >
                  <Text style={[styles.smallActionText, { color: colors.textPrimary }]}>
                    Add expense
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => navigateToMoney({ addTransaction: 'income' })}
                  style={[
                    styles.smallAction,
                    { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill },
                  ]}
                >
                  <Text style={[styles.smallActionText, { color: colors.textPrimary }]}>
                    Add income
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            recentTransactions.map((transaction, index) => (
              <View
                key={transaction.id}
                style={[
                  styles.transactionRow,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.line,
                  },
                ]}
              >
                <View style={styles.transactionCopy}>
                  <Text
                    style={[styles.transactionTitle, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {transaction.description || transaction.category || 'Transaction'}
                  </Text>
                  <Text style={[styles.transactionSubtext, { color: colors.textSecondary }]}>
                    {[transaction.category, transaction.transaction_date
                      ? formatDate(transaction.transaction_date)
                      : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.transactionAmount,
                    {
                      color: transaction.type === 'income'
                        ? colors.positive
                        : colors.textPrimary,
                    },
                  ]}
                >
                  {transaction.type === 'income' ? '+' : '−'}
                  {maskOrFormat(transaction.amount)}
                </Text>
              </View>
            ))
          )}
        </View>

        <Pressable
          onPress={() => navigation.navigate('Nemo')}
          style={[
            styles.askNemoRow,
            {
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              padding: spacing.md,
            },
          ]}
          accessibilityRole="button"
        >
          <Feather name="message-circle" size={20} color={colors.mint} />
          <View style={styles.askNemoCopy}>
            <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
              Ask Nemo about your month
            </Text>
            <Text style={[styles.rowSubtext, { color: colors.textSecondary }]}>
              Chat with Nemo about your finances
            </Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.textMuted} />
        </Pressable>
      </ScrollView>

      <Pressable
        onPress={() => navigateToMoney({ addTransaction: 'expense' })}
        style={[
          styles.floatingButton,
          {
            right: spacing.screen,
            bottom: tabBarHeight + insets.bottom + spacing.md,
            backgroundColor: colors.mint,
            borderRadius: radii.pill,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Add an entry"
      >
        <Feather name="plus" size={24} color={colors.onMint} />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    fontSize: TYPOGRAPHY.bodySize,
    marginTop: SPACING.md,
  },
  scrollContent: {
    paddingBottom: SPACING.scrollBottom,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  headerAvatar: { flexShrink: 0 },
  greeting: {
    flex: 1,
    minWidth: 0,
    fontSize: TYPOGRAPHY.headingSize,
    fontWeight: '700',
  },
  visibilityButton: {
    width: 44,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    position: 'relative',
    overflow: 'visible',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DEEP_SEA_TOKENS.heroBorder,
    padding: SPACING.md,
    minHeight: 208,
    justifyContent: 'center',
  },
  heroMascot: {
    position: 'absolute',
    width: 96,
    height: 96,
    right: -SPACING.xs,
    bottom: -SPACING.xs,
  },
  zeroHeroContent: {
    flex: 1,
    paddingRight: SPACING.xl * 3,
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  dataHeroContent: {
    paddingRight: SPACING.xl * 3,
  },
  heroEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroEyebrow: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '700',
  },
  zeroHeroTitle: {
    fontSize: TYPOGRAPHY.titleSize,
    fontWeight: '700',
    lineHeight: TYPOGRAPHY.titleSize + SPACING.xs,
  },
  heroSubtext: {
    fontSize: TYPOGRAPHY.bodySize,
    lineHeight: TYPOGRAPHY.bodySize + SPACING.xs,
  },
  heroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  primaryAction: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  primaryActionText: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '700',
  },
  ghostAction: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  ghostActionText: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '600',
  },
  heroAmount: {
    marginTop: SPACING.sm,
    fontSize: TYPOGRAPHY.heroSize,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  heroTotals: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heroTotalColumn: {
    flex: 1,
    gap: SPACING.xs,
  },
  heroDivider: {
    width: StyleSheet.hairlineWidth,
    height: SPACING.xl,
    marginHorizontal: SPACING.md,
  },
  heroTotalValue: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '700',
  },
  heroTotalLabel: {
    fontSize: TYPOGRAPHY.captionSize,
    textTransform: 'capitalize',
  },
  estimateLine: {
    marginTop: SPACING.sm,
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '600',
  },
  sectionSurface: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    gap: SPACING.xs,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.headingSize,
    fontWeight: '700',
  },
  progressCount: {
    fontSize: TYPOGRAPHY.captionSize,
  },
  progressTrack: {
    height: SPACING.xs,
    overflow: 'hidden',
    marginVertical: SPACING.xs,
  },
  progressFill: {
    height: '100%',
  },
  setupRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  setupLabel: {
    flex: 1,
    fontSize: TYPOGRAPHY.bodySize,
  },
  warningRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  warningCopy: {
    flex: 1,
    gap: SPACING.xs,
  },
  warningTitle: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '600',
  },
  warningDetail: {
    fontSize: TYPOGRAPHY.captionSize,
  },
  commitmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  commitmentCopy: {
    flex: 1,
    gap: SPACING.xs,
  },
  rowTitle: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '700',
  },
  rowValue: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '700',
  },
  rowSubtext: {
    fontSize: TYPOGRAPHY.captionSize,
    lineHeight: TYPOGRAPHY.captionSize + SPACING.xs,
  },
  goalSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  goalCopy: {
    flex: 1,
    gap: SPACING.xs,
  },
  categoryRow: {
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  flowStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
    paddingVertical: SPACING.sm,
  },
  flowItem: {
    flex: 1,
    minWidth: 0,
    gap: SPACING.xs,
  },
  flowLabel: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '600',
  },
  flowValue: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '800',
  },
  breakdownHeading: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '700',
    marginTop: SPACING.xs,
  },
  emptyBreakdown: {
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  categoryName: {
    flex: 1,
    fontSize: TYPOGRAPHY.bodySize,
    textTransform: 'capitalize',
  },
  categoryAmount: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '600',
  },
  categoryTrack: {
    height: SPACING.xs,
    overflow: 'hidden',
  },
  categoryFill: {
    height: '100%',
  },
  categoryShare: {
    fontSize: TYPOGRAPHY.captionSize,
  },
  emptyTransactions: {
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  smallAction: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  smallActionText: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: '600',
  },
  transactionRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  transactionCopy: {
    flex: 1,
    gap: SPACING.xs,
  },
  transactionTitle: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '600',
  },
  transactionSubtext: {
    fontSize: TYPOGRAPHY.captionSize,
  },
  transactionAmount: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: '700',
  },
  askNemoRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  askNemoCopy: {
    flex: 1,
    gap: SPACING.xs,
  },
  floatingButton: {
    position: 'absolute',
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowOpacity: 0.2,
    shadowRadius: SPACING.sm,
    shadowOffset: { width: 0, height: SPACING.xs },
  },
});
