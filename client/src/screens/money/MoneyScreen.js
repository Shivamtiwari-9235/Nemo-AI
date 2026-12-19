import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from '../../api/transactionsApi';
import { listBudgets, createBudget, updateBudget } from '../../api/budgetsApi';
import { getDashboardBudgets } from '../../api/dashboardApi';
import { useTheme } from '../../theme/ThemeContext';
import AppCard from '../../components/ui/AppCard';
import StateBanner from '../../components/ui/StateBanner';
import { formatDate, formatMoney, formatMonth } from '../../utils/formatters';
import StatementsScreen from '../statements/StatementsScreen';

const INCOME_CATEGORIES = ['salary', 'business', 'freelance', 'investments', 'allowance', 'other'];
const EXPENSE_CATEGORIES = [
  'housing',
  'groceries',
  'transportation',
  'utilities',
  'shopping',
  'entertainment',
  'subscriptions',
  'healthcare',
  'other',
];

function groupTransactionsByDate(items) {
  const groups = new Map();
  for (const tx of items) {
    const dateKey = tx.transaction_date || 'Undated';
    if (!groups.has(dateKey)) groups.set(dateKey, []);
    groups.get(dateKey).push(tx);
  }
  return Array.from(groups.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

export default function MoneyScreen({ navigation, route }) {
  const { colors, radii, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const [segment, setSegment] = useState('transactions'); // 'transactions' | 'budgets'
  const [showStatements, setShowStatements] = useState(false);

  // Transactions state
  const [transactions, setTransactions] = useState([]);
  const [txFilterType, setTxFilterType] = useState(''); // '' | 'income' | 'expense'
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState('');

  // Budgets state
  const [budgets, setBudgets] = useState([]);
  const [dashboardBudgets, setDashboardBudgets] = useState(null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState('');
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetCategory, setBudgetCategory] = useState('overall');
  const [budgetMonth, setBudgetMonth] = useState(new Date().toISOString().slice(0, 7));
  const [budgetFormError, setBudgetFormError] = useState('');
  const [budgetSubmitting, setBudgetSubmitting] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  // Add / Edit Transaction Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [formType, setFormType] = useState('expense');
  const [formAmount, setFormAmount] = useState('');
  const [formCategory, setFormCategory] = useState('groceries');
  const [formDescription, setFormDescription] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchTransactions = useCallback(async (typeFilter = txFilterType) => {
    setTxError('');
    try {
      const filters = {};
      if (typeFilter === 'income' || typeFilter === 'expense') {
        filters.type = typeFilter;
      }
      const data = await listTransactions(filters);
      const list = Array.isArray(data)
        ? data
        : (data && Array.isArray(data.items) ? data.items : []);
      setTransactions(list);
    } catch (err) {
      setTxError(err && err.message ? err.message : 'Unable to load transactions.');
    }
  }, [txFilterType]);

  const fetchBudgetsData = useCallback(async () => {
    setBudgetError('');
    try {
      const [rawBudgets, dashBudgets] = await Promise.all([
        listBudgets().catch(() => null),
        getDashboardBudgets().catch(() => null),
      ]);
      if (rawBudgets === null && dashBudgets === null) {
        setBudgetError('Unable to load budgets.');
        return;
      }
      const budgetList = Array.isArray(rawBudgets)
        ? rawBudgets
        : (rawBudgets && Array.isArray(rawBudgets.items) ? rawBudgets.items : []);
      if (rawBudgets !== null) setBudgets(budgetList);
      if (dashBudgets !== null) {
        setDashboardBudgets(dashBudgets && typeof dashBudgets === 'object' ? dashBudgets : null);
      }
    } catch (err) {
      setBudgetError(err && err.message ? err.message : 'Unable to load budgets.');
    }
  }, []);

  const loadAll = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setTxLoading(true);
      setBudgetLoading(true);
    }
    await Promise.all([fetchTransactions(txFilterType), fetchBudgetsData()]);
    setTxLoading(false);
    setBudgetLoading(false);
    setRefreshing(false);
  }, [fetchTransactions, fetchBudgetsData, txFilterType]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleFilterChange = async (nextType) => {
    setTxFilterType(nextType);
    setTxLoading(true);
    await fetchTransactions(nextType);
    setTxLoading(false);
  };

  const groupedTransactions = useMemo(
    () => groupTransactionsByDate(transactions),
    [transactions]
  );

  const isBankStatementEdit = Boolean(editingTx && editingTx.source === 'bank_statement');

  const openAddModal = useCallback((type = 'expense') => {
    setEditingTx(null);
    setFormType(type);
    setFormAmount('');
    setFormCategory(type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
    setFormDescription('');
    setFormDate('');
    setFormError('');
    setModalVisible(true);
  }, []);

  const openAddBudgetModal = () => {
    setEditingBudget(null);
    setBudgetAmount('');
    setBudgetCategory('overall');
    setBudgetMonth(new Date().toISOString().slice(0, 7));
    setBudgetFormError('');
    setBudgetModalVisible(true);
  };

  const openEditBudgetModal = (budget) => {
    if (!budget || !budget.id) {
      setBudgetError('Budget identifier is missing; refresh and try again.');
      return;
    }
    setEditingBudget(budget);
    setBudgetAmount(budget.limit_amount !== undefined && budget.limit_amount !== null
      ? String(budget.limit_amount)
      : '');
    setBudgetCategory(budget.category || 'overall');
    setBudgetMonth(budget.month_year || new Date().toISOString().slice(0, 7));
    setBudgetFormError('');
    setBudgetModalVisible(true);
  };

  useEffect(() => {
    const openStatements = route && route.params && route.params.openStatements;
    const addTransaction = route && route.params && route.params.addTransaction;
    const initialSegment = route && route.params && route.params.initialSegment;
    if (openStatements === true) {
      setShowStatements(true);
    } else if (addTransaction === 'income' || addTransaction === 'expense') {
      setSegment('transactions');
      setTxFilterType('');
      openAddModal(addTransaction);
    } else if (initialSegment === 'transactions' || initialSegment === 'budgets') {
      setSegment(initialSegment);
    } else {
      return;
    }

    navigation.setParams({
      addTransaction: undefined,
      initialSegment: undefined,
      openStatements: undefined,
    });
  }, [
    navigation,
    openAddModal,
    route && route.params && route.params.openStatements,
    route && route.params && route.params.addTransaction,
    route && route.params && route.params.initialSegment,
  ]);

  const openEditModal = (tx) => {
    setEditingTx(tx);
    setFormType(tx.type || 'expense');
    setFormAmount(tx.amount !== undefined && tx.amount !== null ? String(tx.amount) : '');
    setFormCategory(tx.category || (tx.type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]));
    setFormDescription(tx.description || '');
    setFormDate(tx.transaction_date || '');
    setFormError('');
    setModalVisible(true);
  };

  const handleTypeSelect = (nextType) => {
    if (isBankStatementEdit) return;
    setFormType(nextType);
    const allowed = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!allowed.includes(formCategory)) {
      setFormCategory(allowed[0]);
    }
  };

  const handleSaveTransaction = async () => {
    setFormError('');
    const allowedCats = formType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!allowedCats.includes(formCategory)) {
      setFormError('Select a valid category for this transaction type.');
      return;
    }

    if (isBankStatementEdit) {
      // Bank statement transactions allow editing ONLY category and description
      setSubmitting(true);
      try {
        await updateTransaction(editingTx.id, {
          category: formCategory,
          description: formDescription.trim(),
        });
        setModalVisible(false);
        await loadAll({ isRefresh: true });
      } catch (err) {
        setFormError(err && err.message ? err.message : 'Unable to update transaction.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedAmount = formAmount.trim();
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(trimmedAmount) || Number(trimmedAmount) <= 0) {
      setFormError('Enter a positive amount with up to 2 decimal places.');
      return;
    }

    const trimmedDate = formDate.trim();
    if (trimmedDate) {
      const m = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(trimmedDate);
      if (!m) {
        setFormError('Date must be in YYYY-MM-DD format.');
        return;
      }
      const y = Number(m[1]);
      const mo = Number(m[2]);
      const d = Number(m[3]);
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
        setFormError('Enter a valid calendar date in YYYY-MM-DD format.');
        return;
      }
    }

    const payload = {
      type: formType,
      amount: trimmedAmount,
      category: formCategory,
      description: formDescription.trim(),
    };

    if (trimmedDate) {
      payload.transaction_date = trimmedDate;
    }

    setSubmitting(true);
    try {
      if (editingTx) {
        await updateTransaction(editingTx.id, payload);
      } else {
        await createTransaction(payload);
      }
      setModalVisible(false);
      await loadAll({ isRefresh: true });
    } catch (err) {
      setFormError(err && err.message ? err.message : 'Unable to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBudget = async () => {
    setBudgetFormError('');
    const trimmedAmount = budgetAmount.trim();
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(trimmedAmount)) {
      setBudgetFormError('Enter an amount with up to 2 decimal places.');
      return;
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(budgetMonth)) {
      setBudgetFormError('Period must be in YYYY-MM format.');
      return;
    }
    if (!['overall', ...EXPENSE_CATEGORIES].includes(budgetCategory)) {
      setBudgetFormError('Select a valid budget category.');
      return;
    }

    const payload = {
      month_year: budgetMonth,
      category: budgetCategory,
      limit_amount: Number(trimmedAmount),
    };

    setBudgetSubmitting(true);
    try {
      const savedBudget = editingBudget
        ? await updateBudget(editingBudget.id, payload)
        : await createBudget(payload);

      setBudgets((previous) => {
        const remaining = previous.filter((item) => item.id !== savedBudget.id);
        return [...remaining, savedBudget].sort((a, b) => (
          a.month_year < b.month_year ? 1 : a.month_year > b.month_year ? -1 : 0
        ));
      });
      setDashboardBudgets((previous) => (
        previous && previous.month_year === savedBudget.month_year ? null : previous
      ));
      setBudgetModalVisible(false);
      await fetchBudgetsData();
    } catch (err) {
      setBudgetFormError(err && err.message ? err.message : 'Unable to save budget.');
    } finally {
      setBudgetSubmitting(false);
    }
  };

  const confirmDelete = (tx) => {
    Alert.alert(
      'Delete transaction?',
      `Remove "${tx.description || tx.category}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!tx || !tx.id) {
              setTxError('Transaction identifier is missing; refresh and try again.');
              return;
            }
            try {
              await deleteTransaction(tx.id);
              await loadAll({ isRefresh: true });
            } catch (err) {
              setTxError(err && err.message ? err.message : 'Unable to delete transaction.');
            }
          },
        },
      ]
    );
  };

  const handleStatementsPress = () => {
    setShowStatements(true);
  };

  const availableCategories = formType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  // Map backend dashboard budgets if available (never calculate spent/progress on client)
  const rawOverallBudgets = budgets.filter((budget) => budget && budget.category === 'overall');
  const overallBudget = rawOverallBudgets[0] ||
    (dashboardBudgets && dashboardBudgets.overall ? dashboardBudgets.overall : null);
  const displayOverallBudgets = rawOverallBudgets.length > 0
    ? rawOverallBudgets
    : overallBudget
      ? [{ ...overallBudget, month_year: dashboardBudgets.month_year }]
      : [];
  const dashboardCategoryBudgets = useMemo(() => {
    const cats = dashboardBudgets && Array.isArray(dashboardBudgets.categories)
      ? dashboardBudgets.categories
      : [];
    const seen = new Set();
    const deduped = [];
    for (const c of cats) {
      if (!c || !c.category || c.category === 'overall') continue;
      if (seen.has(c.category)) continue;
      seen.add(c.category);
      deduped.push(c);
    }
    return deduped;
  }, [dashboardBudgets]);

  const categoryBudgetMap = useMemo(() => {
    const map = {};
    for (const c of dashboardCategoryBudgets) {
      map[c.category] = c;
    }
    return map;
  }, [dashboardCategoryBudgets]);

  if (showStatements) {
    return (
      <StatementsScreen
        onBack={() => setShowStatements(false)}
        onConfirmed={() => {
          loadAll({ isRefresh: true });
        }}
      />
    );
  }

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
            onRefresh={() => loadAll({ isRefresh: true })}
            tintColor={colors.accent}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Money</Text>
          <Pressable
            onPress={handleStatementsPress}
            style={[
              styles.statementsBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.pill,
                gap: spacing.xs,
              },
            ]}
            accessibilityRole="button"
          >
            <Feather name="file-text" size={16} color={colors.accent} />
            <Text style={[styles.statementsBtnText, { color: colors.accent }]}>Import statement</Text>
          </Pressable>
        </View>

        {/* Segmented Switch: Transactions | Budgets */}
        <View style={[styles.segmentBar, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}>
          <Pressable
            onPress={() => setSegment('transactions')}
            style={[
              styles.segmentItem,
              { borderRadius: radii.sm },
              segment === 'transactions' && { backgroundColor: colors.surface },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'transactions' ? colors.textPrimary : colors.textSecondary },
              ]}
            >
              Transactions
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSegment('budgets')}
            style={[
              styles.segmentItem,
              { borderRadius: radii.sm },
              segment === 'budgets' && { backgroundColor: colors.surface },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'budgets' ? colors.textPrimary : colors.textSecondary },
              ]}
            >
              Budgets
            </Text>
          </Pressable>
        </View>

        {segment === 'transactions' ? (
          <>
            {/* Quick Add Actions */}
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => openAddModal('income')}
                style={[styles.addBtn, { backgroundColor: colors.successSoft, borderRadius: radii.md }]}
              >
                <Text style={[styles.addBtnText, { color: colors.success }]}>+ Add Income</Text>
              </Pressable>
              <Pressable
                onPress={() => openAddModal('expense')}
                style={[styles.addBtn, { backgroundColor: colors.accentSoft, borderRadius: radii.md }]}
              >
                <Text style={[styles.addBtnText, { color: colors.accent }]}>+ Add Expense</Text>
              </Pressable>
            </View>

            {/* Backend-supported type filters */}
            <View style={styles.filterRow}>
              {[
                { key: '', label: 'All' },
                { key: 'income', label: 'Income' },
                { key: 'expense', label: 'Expense' },
              ].map((f) => {
                const active = txFilterType === f.key;
                return (
                  <Pressable
                    key={f.label}
                    onPress={() => handleFilterChange(f.key)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.accent : colors.surface,
                        borderColor: active ? colors.accent : colors.border,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text style={[styles.filterText, { color: active ? colors.onMint : colors.textSecondary }]}>
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {txError ? (
              <StateBanner tone="error" message={txError} actionLabel="Retry" onAction={() => loadAll()} />
            ) : null}

            {txLoading ? (
              <View style={styles.centered}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.muted, { color: colors.textSecondary }]}>Loading transactions…</Text>
              </View>
            ) : groupedTransactions.length === 0 ? (
              <AppCard>
                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No transactions found</Text>
                <Text style={[styles.muted, { color: colors.textSecondary }]}>
                  Add an income or expense entry above to populate your ledger.
                </Text>
              </AppCard>
            ) : (
              groupedTransactions.map(([dateKey, rows]) => (
                <View key={dateKey} style={styles.dateGroup}>
                  <Text style={[styles.dateHeader, { color: colors.textSecondary }]}>
                    {formatDate(dateKey)}
                  </Text>
                  <View
                    style={[
                      styles.groupedList,
                      { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
                    ]}
                  >
                    {rows.map((tx, idx) => (
                      <View
                        key={tx.id || `${tx.transaction_date || 'd'}-${tx.category || 'c'}-${idx}`}
                        style={[
                          styles.txRow,
                          idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                        ]}
                      >
                        <Pressable onPress={() => openEditModal(tx)} style={styles.txInfo}>
                          <Text style={[styles.txTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                            {tx.description || tx.category}
                          </Text>
                          <Text style={[styles.txMeta, { color: colors.textMuted }]}>
                            {tx.category}
                            {tx.source ? ` · ${tx.source}` : ''}
                          </Text>
                        </Pressable>
                        <View style={styles.txRight}>
                          <Text
                            style={[
                              styles.txAmount,
                              { color: tx.type === 'income' ? colors.success : colors.textPrimary },
                            ]}
                          >
                            {tx.type === 'income' ? '+' : '-'}{formatMoney(tx.amount)}
                          </Text>
                          <View style={styles.txMiniActions}>
                            <Pressable onPress={() => openEditModal(tx)} style={styles.miniBtn}>
                              <Text style={[styles.miniBtnText, { color: colors.accent }]}>Edit</Text>
                            </Pressable>
                            <Pressable onPress={() => confirmDelete(tx)} style={styles.miniBtn}>
                              <Text style={[styles.miniBtnText, { color: colors.danger }]}>Delete</Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              ))
            )}
          </>
        ) : (
          <>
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
                <Text style={[styles.addBtnText, { color: colors.textPrimary }]}>My Financial Journey</Text>
                <Text style={[styles.muted, { color: colors.textSecondary }]}>Continue setup at your pace</Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.accent} />
            </Pressable>

            {budgetError ? (
              <StateBanner tone="error" message={budgetError} actionLabel="Retry" onAction={() => loadAll()} />
            ) : null}

            {budgetLoading ? (
              <View style={styles.centered}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.muted, { color: colors.textSecondary }]}>Loading budgets…</Text>
              </View>
            ) : budgetError &&
              budgets.length === 0 &&
              !overallBudget &&
              dashboardCategoryBudgets.length === 0 ? null
            : budgets.length === 0 &&
              !overallBudget &&
              dashboardCategoryBudgets.length === 0 &&
              !budgetError ? (
              <AppCard>
                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No budgets set</Text>
                <Text style={[styles.muted, { color: colors.textSecondary }]}>
                  Your backend returned no budget limits for this period.
                </Text>
                <Pressable
                  onPress={openAddBudgetModal}
                  style={[
                    styles.budgetAction,
                    { backgroundColor: colors.accent, borderRadius: radii.md },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.addBtnText, { color: colors.onMint }]}>Set a monthly budget</Text>
                </Pressable>
              </AppCard>
            ) : (
              <View style={styles.budgetList}>
                <Pressable
                  onPress={openAddBudgetModal}
                  style={[
                    styles.budgetAction,
                    { backgroundColor: colors.accent, borderRadius: radii.md },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.addBtnText, { color: colors.onMint }]}>+ Add budget</Text>
                </Pressable>
                {displayOverallBudgets.map((budget, index) => {
                  const dash = dashboardBudgets &&
                    dashboardBudgets.month_year === budget.month_year
                    ? dashboardBudgets.overall
                    : null;
                  return (
                    <AppCard key={budget.id || `overall-${budget.month_year || index}`} style={styles.budgetCard}>
                      <View style={styles.budgetTop}>
                        <Text style={[styles.budgetCat, { color: colors.textPrimary }]}>Overall Budget</Text>
                        {budget.month_year ? (
                          <Text style={[styles.budgetPeriod, { color: colors.textMuted }]}>
                            {formatMonth(budget.month_year)}
                          </Text>
                        ) : null}
                        {budget.id ? (
                          <Pressable onPress={() => openEditBudgetModal(budget)} style={styles.miniBtn}>
                            <Text style={[styles.miniBtnText, { color: colors.accent }]}>Edit</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      {budget.limit_amount !== undefined ? (
                        <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                          Limit: {formatMoney(budget.limit_amount)}
                        </Text>
                      ) : null}
                      {dash && dash.spent_amount !== undefined ? (
                        <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                          Spent: {formatMoney(dash.spent_amount)}
                        </Text>
                      ) : null}
                      {dash && dash.remaining_amount !== undefined ? (
                        <Text style={[styles.budgetMeta, { color: colors.accent }]}>
                          Remaining: {formatMoney(dash.remaining_amount)}
                        </Text>
                      ) : null}
                      {dash && typeof dash.utilization_percent === 'number' ? (
                        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                backgroundColor: colors.accent,
                                width: `${Math.min(100, Math.max(0, dash.utilization_percent))}%`,
                              },
                            ]}
                          />
                        </View>
                      ) : null}
                    </AppCard>
                  );
                })}

                {budgets.length > 0
                  ? budgets
                      .filter((b) => b && b.category !== 'overall')
                      .reduce((acc, b) => {
                        const key = `${b.month_year || ''}:${b.category || ''}`;
                        if (acc.seen.has(key)) return acc;
                        acc.seen.add(key);
                        acc.items.push(b);
                        return acc;
                      }, { seen: new Set(), items: [] })
                      .items.map((b, bIdx) => {
                        const dash = dashboardBudgets &&
                          dashboardBudgets.month_year === b.month_year
                          ? categoryBudgetMap[b.category] || null
                          : null;
                        return (
                          <AppCard
                            key={b.id || `${b.month_year || 'm'}-${b.category || 'c'}-${bIdx}`}
                            style={styles.budgetCard}
                          >
                            <View style={styles.budgetTop}>
                              <Text style={[styles.budgetCat, { color: colors.textPrimary }]}>{b.category}</Text>
                              <Pressable onPress={() => openEditBudgetModal(b)} style={styles.miniBtn}>
                                <Text style={[styles.miniBtnText, { color: colors.accent }]}>Edit</Text>
                              </Pressable>
                              {b.month_year ? (
                                <Text style={[styles.budgetPeriod, { color: colors.textMuted }]}>{formatMonth(b.month_year)}</Text>
                              ) : null}
                            </View>
                            {b.limit_amount !== undefined ? (
                              <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                                Limit: {formatMoney(b.limit_amount)}
                              </Text>
                            ) : null}
                            {dash && dash.spent_amount !== undefined ? (
                              <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                                Spent: {formatMoney(dash.spent_amount)}
                              </Text>
                            ) : null}
                            {dash && dash.remaining_amount !== undefined ? (
                              <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                                Remaining: {formatMoney(dash.remaining_amount)}
                              </Text>
                            ) : null}
                            {dash && dash.status ? (
                              <Text style={[styles.budgetMeta, { color: colors.accent }]}>
                                Status: {dash.status}
                              </Text>
                            ) : null}
                            {dash && typeof dash.utilization_percent === 'number' ? (
                              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
                                <View
                                  style={[
                                    styles.progressFill,
                                    {
                                      backgroundColor: colors.accent,
                                      width: `${Math.min(100, Math.max(0, dash.utilization_percent))}%`,
                                    },
                                  ]}
                                />
                              </View>
                            ) : null}
                          </AppCard>
                        );
                      })
                  : dashboardCategoryBudgets.map((c, cIdx) => (
                      <AppCard
                        key={c.id || `dash-${c.category || 'c'}-${cIdx}`}
                        style={styles.budgetCard}
                      >
                        <View style={styles.budgetTop}>
                          <Text style={[styles.budgetCat, { color: colors.textPrimary }]}>{c.category}</Text>
                          {c.id ? (
                            <Pressable onPress={() => openEditBudgetModal(c)} style={styles.miniBtn}>
                              <Text style={[styles.miniBtnText, { color: colors.accent }]}>Edit</Text>
                            </Pressable>
                          ) : null}
                          {c.month_year ? (
                            <Text style={[styles.budgetPeriod, { color: colors.textMuted }]}>{formatMonth(c.month_year)}</Text>
                          ) : null}
                        </View>
                        {c.limit_amount !== undefined ? (
                          <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                            Limit: {formatMoney(c.limit_amount)}
                          </Text>
                        ) : null}
                        {c.spent_amount !== undefined ? (
                          <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                            Spent: {formatMoney(c.spent_amount)}
                          </Text>
                        ) : null}
                        {c.remaining_amount !== undefined ? (
                          <Text style={[styles.budgetMeta, { color: colors.textSecondary }]}>
                            Remaining: {formatMoney(c.remaining_amount)}
                          </Text>
                        ) : null}
                        {c.status ? (
                          <Text style={[styles.budgetMeta, { color: colors.accent }]}>
                            Status: {c.status}
                          </Text>
                        ) : null}
                        {typeof c.utilization_percent === 'number' ? (
                          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
                            <View
                              style={[
                                styles.progressFill,
                                {
                                  backgroundColor: colors.accent,
                                  width: `${Math.min(100, Math.max(0, c.utilization_percent))}%`,
                                },
                              ]}
                            />
                          </View>
                        ) : null}
                      </AppCard>
                    ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Transaction Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editingTx ? 'Edit Transaction' : formType === 'income' ? 'Add Income' : 'Add Expense'}
            </Text>

            {isBankStatementEdit ? (
              <StateBanner
                tone="warning"
                message="Bank statement entries only allow editing category and description."
              />
            ) : null}

            {formError ? <StateBanner tone="error" message={formError} /> : null}

            {!isBankStatementEdit ? (
              <>
                <View style={styles.actionRow}>
                  {['income', 'expense'].map((t) => {
                    const active = formType === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => handleTypeSelect(t)}
                        style={[
                          styles.addBtn,
                          {
                            backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                            borderRadius: radii.md,
                          },
                        ]}
                      >
                        <Text style={[styles.addBtnText, { color: active ? colors.onMint : colors.textSecondary }]}>
                          {t === 'income' ? 'Income' : 'Expense'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Amount</Text>
                <TextInput
                  value={formAmount}
                  onChangeText={setFormAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { color: colors.textPrimary, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.background },
                  ]}
                />

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  Date (optional, YYYY-MM-DD)
                </Text>
                <TextInput
                  value={formDate}
                  onChangeText={setFormDate}
                  placeholder="2026-12-18"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { color: colors.textPrimary, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.background },
                  ]}
                />
              </>
            ) : null}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
              {availableCategories.map((cat) => {
                const active = formCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setFormCategory(cat)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                        borderColor: active ? colors.accent : colors.border,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text style={[styles.filterText, { color: active ? colors.onMint : colors.textSecondary }]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Description</Text>
            <TextInput
              value={formDescription}
              onChangeText={setFormDescription}
              placeholder="Optional note"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.background },
              ]}
            />

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setModalVisible(false)}
                disabled={submitting}
                style={[styles.modalBtn, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}
              >
                <Text style={[styles.addBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveTransaction}
                disabled={submitting}
                style={[styles.modalBtn, { backgroundColor: colors.accent, borderRadius: radii.md, opacity: submitting ? 0.7 : 1 }]}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.onMint} size="small" />
                ) : (
                  <Text style={[styles.addBtnText, { color: colors.onMint }]}>Save</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={budgetModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBudgetModalVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editingBudget ? 'Edit monthly budget' : 'Set a monthly budget'}
            </Text>

            {budgetFormError ? <StateBanner tone="error" message={budgetFormError} /> : null}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Monthly limit</Text>
            <TextInput
              value={budgetAmount}
              onChangeText={setBudgetAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.background },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Period (YYYY-MM)</Text>
            <TextInput
              value={budgetMonth}
              onChangeText={setBudgetMonth}
              placeholder="2026-12"
              placeholderTextColor={colors.textMuted}
              maxLength={7}
              style={[
                styles.input,
                { color: colors.textPrimary, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.background },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
              {['overall', ...EXPENSE_CATEGORIES].map((category) => {
                const active = budgetCategory === category;
                return (
                  <Pressable
                    key={category}
                    onPress={() => setBudgetCategory(category)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                        borderColor: active ? colors.accent : colors.border,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text style={[styles.filterText, { color: active ? colors.onMint : colors.textSecondary }]}>
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setBudgetModalVisible(false)}
                disabled={budgetSubmitting}
                style={[styles.modalBtn, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.md }]}
              >
                <Text style={[styles.addBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveBudget}
                disabled={budgetSubmitting}
                style={[
                  styles.modalBtn,
                  { backgroundColor: colors.accent, borderRadius: radii.md, opacity: budgetSubmitting ? 0.7 : 1 },
                ]}
              >
                {budgetSubmitting ? (
                  <ActivityIndicator color={colors.onMint} size="small" />
                ) : (
                  <Text style={[styles.addBtnText, { color: colors.onMint }]}>
                    {editingBudget ? 'Save changes' : 'Create budget'}
                  </Text>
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
  },
  title: { fontSize: 24, fontWeight: '800' },
  statementsBtn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  statementsBtnText: { fontSize: 12, fontWeight: '700' },
  segmentBar: { flexDirection: 'row', padding: 4, gap: 4 },
  segmentItem: { flex: 1, paddingVertical: 8, alignItems: 'center' },
  segmentText: { fontSize: 14, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10 },
  addBtn: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  filterText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  centered: { paddingVertical: 32, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  muted: { fontSize: 13 },
  dateGroup: { gap: 6, marginTop: 4 },
  dateHeader: { fontSize: 12, fontWeight: '700', paddingHorizontal: 4 },
  groupedList: { borderWidth: 1, overflow: 'hidden' },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  txInfo: { flex: 1 },
  txTitle: { fontSize: 14, fontWeight: '600' },
  txMeta: { fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
  txRight: { alignItems: 'flex-end' },
  txAmount: { fontSize: 14, fontWeight: '700' },
  txMiniActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  miniBtn: { paddingVertical: 2 },
  miniBtnText: { fontSize: 11, fontWeight: '700' },
  budgetList: { gap: 10 },
  journeyShortcut: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  journeyShortcutCopy: { flex: 1, gap: 2 },
  budgetAction: { paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center' },
  budgetCard: { gap: 6 },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetCat: { fontSize: 15, fontWeight: '700', textTransform: 'capitalize' },
  budgetPeriod: { fontSize: 12 },
  budgetMeta: { fontSize: 13 },
  progressTrack: { height: 6, borderRadius: 999, overflow: 'hidden', marginTop: 4 },
  progressFill: { height: '100%', borderRadius: 999 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: { borderWidth: 1, padding: 18, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  catRow: { gap: 8, paddingVertical: 2 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  modalBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
});
