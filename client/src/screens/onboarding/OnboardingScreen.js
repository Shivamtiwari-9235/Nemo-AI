import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { createCommitment, listCommitments, updateCommitment } from '../../api/commitmentsApi';
import { createExpenseEstimate, listExpenseEstimates, updateExpenseEstimate } from '../../api/expenseEstimatesApi';
import { createIncome, listIncome, updateIncome } from '../../api/incomeApi';
import { updateOnboardingProgress } from '../../api/onboardingApi';
import { createBudget, listBudgets, updateBudget } from '../../api/budgetsApi';
import { getProfile, updateProfile } from '../../api/profileApi';
import { createGoal, listGoals, updateGoal } from '../../api/goalsApi';
import useAudioTranscription from '../../hooks/useAudioTranscription';
import NemoMascot from '../../components/nemo/NemoMascot';
import StateBanner from '../../components/ui/StateBanner';
import { formatMoney } from '../../utils/formatters';
import StatementsScreen from '../statements/StatementsScreen';

const STEPS = [
  { sections: ['personal'], title: 'Basic profile', prompt: 'Tell Nemo a little about you.', primaryField: 'full_name' },
  { sections: ['income'], title: 'Income & pay frequency', prompt: 'Add one source of income and how often you receive it.', primaryField: 'income_amount' },
  { sections: ['expenses'], title: 'Monthly spending & budget', prompt: 'Estimate your monthly spending and set a budget limit.', primaryField: 'expense_amount' },
  { sections: ['commitments', 'goals'], title: 'Savings & financial goals', prompt: 'Add any regular commitments and a savings goal.', primaryField: 'goal_title' },
];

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
const INCOME_FREQUENCIES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'annual', label: 'Annual' },
  { value: 'one_time', label: 'One time' },
];
const COMMITMENT_FREQUENCIES = INCOME_FREQUENCIES.filter((item) => item.value !== 'one_time');
const SECTION_ORDER = ['personal', 'income', 'expenses', 'commitments', 'goals'];
const ONBOARDING_SECTIONS = [...SECTION_ORDER, 'statement'];
const EMPTY_FORM = {
  full_name: '',
  age_range: '',
  employment_status: '',
  occupation: '',
  income_source: '',
  income_amount: '',
  income_category: 'salary',
  income_frequency: 'monthly',
  expense_amount: '',
  expense_category: 'housing',
  budget_amount: '',
  commitment_label: '',
  commitment_amount: '',
  commitment_type: 'other_commitment',
  commitment_frequency: 'monthly',
  goal_title: '',
  goal_target: '',
};

function normalizeList(data) {
  if (Array.isArray(data)) return data;
  return data && Array.isArray(data.items) ? data.items : [];
}

function normalizeCompletedSections(value) {
  if (Array.isArray(value)) {
    return value.reduce((sections, section) => {
      if (ONBOARDING_SECTIONS.includes(section)) sections[section] = true;
      return sections;
    }, {});
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function toMonthlyAmount(amount, frequency) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return 0;
  const multiplier = {
    monthly: 1,
    biweekly: 26 / 12,
    weekly: 52 / 12,
    annual: 1 / 12,
    one_time: 0,
  }[frequency];
  if (multiplier === undefined) return 0;
  return Math.round((value * multiplier + Number.EPSILON) * 100) / 100;
}

function pickPrimaryIncome(incomes) {
  return incomes.find((income) => income && income.is_primary) || incomes[0] || null;
}

export default function OnboardingScreen({
  initialProgress,
  onComplete,
  onBack,
  startAtBeginning = false,
}) {
  const { colors, radii, spacing } = useTheme();
  const [form, setForm] = useState(EMPTY_FORM);
  const [existing, setExisting] = useState({
    income: [],
    expenses: [],
    commitments: [],
    goals: [],
    monthlyBudget: null,
  });
  const [completedSections, setCompletedSections] = useState(() =>
    normalizeCompletedSections(initialProgress && initialProgress.onboarding_sections_done)
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeVoiceField, setActiveVoiceField] = useState('full_name');
  const [voiceVisible, setVoiceVisible] = useState(false);
  const [showStatements, setShowStatements] = useState(false);
  const speech = useAudioTranscription();

  const loadExisting = useCallback(async () => {
    setLoading(true);
    setLoadingError('');
    try {
      const monthYear = new Date().toISOString().slice(0, 7);
      const [profileData, incomeData, expenseData, commitmentData, goalData, budgetData] = await Promise.all([
        getProfile(),
        listIncome(),
        listExpenseEstimates(),
        listCommitments(),
        listGoals(),
        listBudgets({ month_year: monthYear, category: 'overall' }),
      ]);
      const profile = profileData && profileData.profile ? profileData.profile : profileData;
      const income = normalizeList(incomeData);
      const expenses = normalizeList(expenseData);
      const commitments = normalizeList(commitmentData);
      const goals = normalizeList(goalData);
      const monthlyBudget = normalizeList(budgetData).find(
        (budget) => budget && budget.month_year === monthYear && budget.category === 'overall'
      ) || null;
      const primaryIncome = pickPrimaryIncome(income);
      const firstExpense = expenses[0] || null;
      const firstCommitment = commitments[0] || null;
      const firstGoal = goals.find((goal) => goal && goal.status !== 'completed') || goals[0] || null;

      setExisting({ income, expenses, commitments, goals, monthlyBudget });
      setForm((current) => ({
        ...current,
        full_name: (profile && profile.full_name) || '',
        age_range: (profile && profile.age_range) || '',
        employment_status: (profile && profile.employment_status) || '',
        occupation: (profile && profile.occupation) || '',
        income_source: (primaryIncome && primaryIncome.source_name) || '',
        income_amount: primaryIncome ? String(primaryIncome.amount) : '',
        income_category: (primaryIncome && primaryIncome.category) || 'salary',
        income_frequency: (primaryIncome && primaryIncome.frequency) || 'monthly',
        expense_amount: firstExpense ? String(firstExpense.monthly_amount) : '',
        expense_category: (firstExpense && firstExpense.category) || 'housing',
        budget_amount: monthlyBudget ? String(monthlyBudget.limit_amount) : '',
        commitment_label: (firstCommitment && firstCommitment.label) || '',
        commitment_amount: firstCommitment ? String(firstCommitment.amount) : '',
        commitment_type: (firstCommitment && firstCommitment.commitment_type) || 'other_commitment',
        commitment_frequency: (firstCommitment && firstCommitment.frequency) || 'monthly',
        goal_title: (firstGoal && firstGoal.title) || '',
        goal_target: firstGoal ? String(firstGoal.target_amount) : '',
      }));

      const done = normalizeCompletedSections(
        initialProgress && initialProgress.onboarding_sections_done
      );
      setCompletedSections(done);
      const nextStep = STEPS.findIndex((step) =>
        step.sections.some((section) => done[section] !== true)
      );
      setStepIndex(startAtBeginning ? 0 : nextStep < 0 ? STEPS.length : nextStep);
    } catch (error) {
      setLoadingError(error && error.message ? error.message : 'Unable to load your onboarding details.');
    } finally {
      setLoading(false);
    }
  }, [initialProgress, startAtBeginning]);

  useEffect(() => {
    loadExisting();
  }, [loadExisting]);

  useEffect(() => {
    const step = STEPS[stepIndex];
    if (step) setActiveVoiceField(step.primaryField);
  }, [stepIndex]);

  useEffect(() => () => speech.abort(), [speech.abort]);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateSectionProgress = async (sections) => {
    const sectionList = Array.isArray(sections) ? sections : [sections];
    const sectionUpdates = Object.fromEntries(sectionList.map((section) => [section, true]));
    const nextSections = { ...completedSections, ...sectionUpdates };
    const result = await updateOnboardingProgress({
      onboarding_sections_done: sectionUpdates,
    });
    const savedSections = result && result.onboarding_sections_done
      ? normalizeCompletedSections(result.onboarding_sections_done)
      : nextSections;
    setCompletedSections(savedSections);
  };

  const saveCurrentStep = async (section) => {
    if (section === 'personal') {
      const profileUpdates = {};
      ['full_name', 'age_range', 'employment_status', 'occupation'].forEach((field) => {
        if (form[field].trim()) profileUpdates[field] = form[field].trim();
      });
      if (Object.keys(profileUpdates).length > 0) await updateProfile(profileUpdates);
    }

    if (section === 'income' && form.income_amount.trim()) {
      const amount = form.income_amount.trim();
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
        throw new Error('Enter a positive income amount with up to 2 decimal places.');
      }
      const currentIncome = pickPrimaryIncome(existing.income);
      const payload = {
        source_name: form.income_source.trim() || 'Primary income',
        category: form.income_category,
        amount: Number(amount),
        frequency: form.income_frequency,
        is_primary: currentIncome ? Boolean(currentIncome.is_primary) : existing.income.length === 0,
        is_estimate: true,
      };
      const saved = currentIncome
        ? await updateIncome(currentIncome.id, payload)
        : await createIncome(payload);
      setExisting((current) => ({
        ...current,
        income: currentIncome
          ? current.income.map((item) => item.id === saved.id ? saved : item)
          : [...current.income, saved],
      }));
    }

    if (section === 'expenses' && form.expense_amount.trim()) {
      const amount = form.expense_amount.trim();
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount)) {
        throw new Error('Enter a monthly expense amount with up to 2 decimal places.');
      }
      const currentExpense = existing.expenses.find((item) => item.category === form.expense_category);
      const payload = { category: form.expense_category, monthly_amount: Number(amount) };
      const saved = currentExpense
        ? await updateExpenseEstimate(currentExpense.id, payload)
        : await createExpenseEstimate(payload);
      setExisting((current) => ({
        ...current,
        expenses: currentExpense
          ? current.expenses.map((item) => item.id === saved.id ? saved : item)
          : [...current.expenses, saved],
      }));
    }

    if (section === 'expenses' && form.budget_amount.trim()) {
      const amount = form.budget_amount.trim();
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount)) {
        throw new Error('Enter a monthly budget limit with up to 2 decimal places.');
      }
      const monthYear = new Date().toISOString().slice(0, 7);
      const payload = {
        month_year: monthYear,
        category: 'overall',
        limit_amount: Number(amount),
      };
      if (existing.monthlyBudget && !existing.monthlyBudget.id) {
        throw new Error('The saved budget is missing its identifier. Refresh and try again.');
      }
      const saved = existing.monthlyBudget
        ? await updateBudget(existing.monthlyBudget.id, payload)
        : await createBudget(payload);
      setExisting((current) => ({ ...current, monthlyBudget: saved }));
    }

    if (section === 'commitments' && form.commitment_amount.trim()) {
      const amount = form.commitment_amount.trim();
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
        throw new Error('Enter a positive commitment amount with up to 2 decimal places.');
      }
      const currentCommitment = existing.commitments[0] || null;
      const payload = {
        commitment_type: form.commitment_type,
        label: form.commitment_label.trim() || 'Recurring commitment',
        amount: Number(amount),
        frequency: form.commitment_frequency,
        is_estimate: true,
      };
      const saved = currentCommitment
        ? await updateCommitment(currentCommitment.id, payload)
        : await createCommitment(payload);
      setExisting((current) => ({
        ...current,
        commitments: currentCommitment
          ? current.commitments.map((item) => item.id === saved.id ? saved : item)
          : [...current.commitments, saved],
      }));
    }

    if (section === 'goals') {
      const title = form.goal_title.trim();
      const target = form.goal_target.trim();
      if (title || target) {
        if (!title || !/^\d{1,10}(\.\d{1,2})?$/.test(target) || Number(target) <= 0) {
          throw new Error('Enter a goal name and a positive target amount.');
        }
        const currentGoal = existing.goals.find((goal) => goal && goal.status !== 'completed') || null;
        const payload = {
          title,
          target_amount: Number(target),
          ...(currentGoal && currentGoal.current_amount !== undefined
            ? { current_amount: Number(currentGoal.current_amount) }
            : {}),
        };
        const saved = currentGoal
          ? await updateGoal(currentGoal.id, payload)
          : await createGoal(payload);
        setExisting((current) => ({
          ...current,
          goals: currentGoal
            ? current.goals.map((goal) => goal.id === saved.id ? saved : goal)
            : [...current.goals, saved],
        }));
      }
    }
  };

  const handleContinue = async () => {
    if (saving) return;
    const step = STEPS[stepIndex];
    if (!step) return;
    setSaving(true);
    setSaveError('');
    try {
      for (const section of step.sections) {
        await saveCurrentStep(section);
      }
      await updateSectionProgress(step.sections);
      setStepIndex((current) => Math.min(current + 1, STEPS.length));
    } catch (error) {
      setSaveError(error && error.message ? error.message : 'Unable to save this onboarding step.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (saving) return;
    const step = STEPS[stepIndex];
    if (!step) return;
    setSaving(true);
    setSaveError('');
    try {
      await updateSectionProgress(step.sections);
      setStepIndex((current) => Math.min(current + 1, STEPS.length));
    } catch (error) {
      setSaveError(error && error.message ? error.message : 'Unable to update onboarding progress.');
    } finally {
      setSaving(false);
    }
  };

  const finishOnboarding = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const result = await updateOnboardingProgress({
        onboarding_sections_done: completedSections,
        onboarding_completed: true,
      });
      onComplete(result);
    } catch (error) {
      setSaveError(error && error.message ? error.message : 'Unable to finish onboarding.');
    } finally {
      setSaving(false);
    }
  };

  const openVoiceInput = () => {
    Keyboard.dismiss();
    speech.clear();
    setVoiceVisible(true);
    speech.start();
  };

  const closeVoiceInput = () => {
    speech.abort();
    setVoiceVisible(false);
  };

  const applyTranscript = () => {
    const text = speech.transcript.trim();
    if (!text) return;
    updateField(activeVoiceField, text);
    closeVoiceInput();
  };

  const monthlyIncome = useMemo(
    () => existing.income.reduce(
      (total, income) => total + toMonthlyAmount(income.amount, income.frequency),
      0
    ),
    [existing.income]
  );
  const monthlySpending = useMemo(
    () => existing.expenses.reduce(
      (total, expense) => total + Number(expense.monthly_amount || 0),
      0
    ),
    [existing.expenses]
  );
  const goalTotals = useMemo(
    () => existing.goals.reduce(
      (totals, goal) => ({
        current: totals.current + Number(goal.current_amount || 0),
        target: totals.target + Number(goal.target_amount || 0),
      }),
      { current: 0, target: 0 }
    ),
    [existing.goals]
  );

  if (showStatements) {
    return (
      <StatementsScreen
        onBack={() => setShowStatements(false)}
        onConfirmed={async () => {
          try {
            await updateSectionProgress('statement');
          } catch (error) {
            setSaveError(error && error.message ? error.message : 'Statement imported, but onboarding progress could not be saved.');
          }
          setShowStatements(false);
        }}
      />
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={styles.centered}>
          <NemoMascot state="thinking" expression="thinking" size={76} />
          <ActivityIndicator color={colors.accent} />
          <Text style={[styles.body, { color: colors.textSecondary }]}>Getting things ready…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loadingError) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <View style={[styles.errorContent, { padding: spacing.screen }]}>
          <NemoMascot state="thinking" expression="concerned" size={84} />
          <StateBanner tone="error" message={loadingError} actionLabel="Retry" onAction={loadExisting} />
          {onBack ? (
            <Pressable
              onPress={onBack}
              style={[styles.primaryButton, { backgroundColor: colors.accent, borderRadius: radii.md }]}
            >
              <Text style={[styles.primaryButtonText, { color: colors.onMint }]}>Back</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => onComplete({ onboarding_completed: true })}
              style={[styles.primaryButton, { backgroundColor: colors.accent, borderRadius: radii.md }]}
            >
              <Text style={[styles.primaryButtonText, { color: colors.onMint }]}>Continue to Nemo</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const step = STEPS[stepIndex];
  const summary = !step;
  const totalSteps = STEPS.length + 1;
  const visibleStep = summary ? totalSteps : stepIndex + 1;
  const voiceStatusText = speech.status === 'listening'
    ? 'Listening…'
    : speech.status === 'processing'
      ? 'Processing…'
      : speech.status === 'permission-needed'
        ? 'Permission needed'
        : speech.transcript
          ? 'Transcript ready to review'
          : 'Tap the microphone to start speaking.';

  const renderInput = (field, label, options = {}) => (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        value={form[field]}
        onChangeText={(text) => updateField(field, text)}
        onFocus={() => setActiveVoiceField(field)}
        placeholder={options.placeholder || ''}
        placeholderTextColor={colors.textMuted}
        keyboardType={options.keyboardType || 'default'}
        autoCapitalize={options.autoCapitalize || 'sentences'}
        maxLength={options.maxLength || 100}
        editable={!saving}
        style={[
          styles.input,
          {
            color: colors.textPrimary,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.md,
          },
        ]}
      />
    </View>
  );

  const renderChoices = (field, items) => (
    <View style={styles.choiceWrap}>
      {items.map((item) => {
        const value = typeof item === 'string' ? item : item.value;
        const label = typeof item === 'string' ? item : item.label;
        const active = form[field] === value;
        return (
          <Pressable
            key={value}
            onPress={() => updateField(field, value)}
            style={[
              styles.choice,
              {
                backgroundColor: active ? colors.accent : colors.surface,
                borderColor: active ? colors.accent : colors.border,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text style={[styles.choiceText, { color: active ? colors.onMint : colors.textSecondary }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            padding: spacing.screen,
            paddingBottom: spacing.xl,
            gap: spacing.md,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            {onBack ? (
              <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to Me">
                <Feather name="arrow-left" size={22} color={colors.accent} />
              </Pressable>
            ) : null}
            <NemoMascot
              state={summary ? 'happy' : 'idle'}
              expression={summary ? 'happy' : 'neutral'}
              size={58}
            />
            <View style={styles.headerCopy}>
              <Text style={[styles.eyebrow, { color: colors.accent }]}>
                {`STEP ${visibleStep} OF ${totalSteps}`}
              </Text>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {summary ? 'All set!' : step.title}
              </Text>
            </View>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${(visibleStep / totalSteps) * 100}%`,
                  backgroundColor: colors.accent,
                  borderRadius: radii.pill,
                },
              ]}
            />
          </View>

          {saveError ? <StateBanner tone="error" message={saveError} /> : null}

          {summary ? (
            <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg }]}>
              <NemoMascot state="happy" expression="celebrating" size={112} />
              <Text style={[styles.summaryTitle, { color: colors.textPrimary }]}>Income each month</Text>
              <Text style={[styles.summaryAmount, { color: colors.accent }]}>{formatMoney(monthlyIncome)}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                Estimated from your saved income and pay frequency.
              </Text>
              <View style={styles.summaryMetrics}>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Monthly spending</Text>
                  <Text style={[styles.summaryMetricValue, { color: colors.textPrimary }]}>
                    {formatMoney(monthlySpending)}
                  </Text>
                </View>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Budget limit</Text>
                  <Text style={[styles.summaryMetricValue, { color: colors.textPrimary }]}>
                    {existing.monthlyBudget
                      ? formatMoney(existing.monthlyBudget.limit_amount)
                      : 'Not set'}
                  </Text>
                </View>
                <View style={styles.summaryMetric}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Saved toward goals</Text>
                  <Text style={[styles.summaryMetricValue, { color: colors.textPrimary }]}>
                    {formatMoney(goalTotals.current)} / {formatMoney(goalTotals.target)}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setShowStatements(true)}
                style={[
                  styles.secondaryButton,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, borderRadius: radii.md },
                ]}
              >
                <Feather name="file-text" size={17} color={colors.accent} />
                <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                  Import a statement (optional)
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{step.prompt}</Text>
              <Pressable
                onPress={openVoiceInput}
                disabled={saving}
                style={[
                  styles.voiceButton,
                  { backgroundColor: colors.accentSoft, borderColor: colors.border, borderRadius: radii.pill },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Talk to Nemo"
              >
                <Feather name="mic" size={17} color={colors.accent} />
                <Text style={[styles.secondaryButtonText, { color: colors.accent }]}>Talk to Nemo</Text>
              </Pressable>

              {step.sections.includes('personal') ? (
                <>
                  {renderInput('full_name', 'Your name', { placeholder: 'Name' })}
                  {renderInput('age_range', 'Age range', { placeholder: 'e.g. 25–34' })}
                  {renderInput('employment_status', 'Work status', { placeholder: 'Employed, studying, self-employed…' })}
                  {renderInput('occupation', 'Work or occupation', { placeholder: 'e.g. Teacher, designer…' })}
                </>
              ) : null}

              {step.sections.includes('income') ? (
                <>
                  {renderInput('income_source', 'Income source', { placeholder: 'Salary, freelance…' })}
                  {renderInput('income_amount', 'Amount per pay period', { keyboardType: 'decimal-pad', placeholder: '0.00' })}
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
                  {renderChoices('income_category', INCOME_CATEGORIES)}
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Pay frequency</Text>
                  {renderChoices('income_frequency', INCOME_FREQUENCIES)}
                </>
              ) : null}

              {step.sections.includes('expenses') ? (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Expense category</Text>
                  {renderChoices('expense_category', EXPENSE_CATEGORIES)}
                  {renderInput('expense_amount', 'Monthly amount', { keyboardType: 'decimal-pad', placeholder: '0.00' })}
                  {renderInput('budget_amount', 'Overall monthly budget limit', { keyboardType: 'decimal-pad', placeholder: 'Optional' })}
                </>
              ) : null}

              {step.sections.includes('commitments') ? (
                <>
                  {renderInput('commitment_label', 'Name', { placeholder: 'Rent, loan payment…' })}
                  {renderInput('commitment_amount', 'Amount per period', { keyboardType: 'decimal-pad', placeholder: '0.00' })}
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
                  {renderChoices('commitment_type', [
                    { value: 'debt_repayment', label: 'Debt repayment' },
                    { value: 'other_commitment', label: 'Other' },
                  ])}
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Frequency</Text>
                  {renderChoices('commitment_frequency', COMMITMENT_FREQUENCIES)}
                </>
              ) : null}

              {step.sections.includes('goals') ? (
                <>
                  {renderInput('goal_title', 'Goal name', { placeholder: 'Emergency fund, trip…' })}
                  {renderInput('goal_target', 'Target amount', { keyboardType: 'decimal-pad', placeholder: '0.00' })}
                </>
              ) : null}

              <View style={styles.actionRow}>
                {stepIndex > 0 ? (
                  <Pressable
                    onPress={() => setStepIndex((current) => current - 1)}
                    disabled={saving}
                    style={[
                      styles.secondaryAction,
                      { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.md },
                    ]}
                  >
                    <Text style={[styles.secondaryButtonText, { color: colors.textSecondary }]}>Back</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={handleSkip}
                  disabled={saving}
                  style={[
                    styles.secondaryAction,
                    { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.md },
                  ]}
                >
                  <Text style={[styles.secondaryButtonText, { color: colors.textSecondary }]}>Skip</Text>
                </Pressable>
                <Pressable
                  onPress={handleContinue}
                  disabled={saving}
                  style={[
                    styles.primaryAction,
                    { backgroundColor: colors.accent, borderRadius: radii.md, opacity: saving ? 0.7 : 1 },
                  ]}
                >
                  {saving ? <ActivityIndicator color={colors.onMint} size="small" /> : (
                    <Text style={[styles.primaryButtonText, { color: colors.onMint }]}>Continue</Text>
                  )}
                </Pressable>
              </View>
            </>
          )}

          {summary ? (
            <Pressable
              onPress={finishOnboarding}
              disabled={saving}
              style={[
                styles.primaryButton,
                { backgroundColor: colors.accent, borderRadius: radii.md, opacity: saving ? 0.7 : 1 },
              ]}
            >
              {saving ? <ActivityIndicator color={colors.onMint} size="small" /> : (
                <Text style={[styles.primaryButtonText, { color: colors.onMint }]}>Finish setup</Text>
              )}
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={voiceVisible}
        transparent
        animationType="slide"
        onRequestClose={closeVoiceInput}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.voiceSheet, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg }]}>
            <NemoMascot
              state={speech.isListening ? 'listening' : speech.status === 'processing' ? 'thinking' : 'idle'}
              expression="curious"
              size={112}
            />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Talk to Nemo</Text>
            <Text style={[styles.body, { color: colors.accent }]}>{voiceStatusText}</Text>
            {speech.error ? <StateBanner tone="warning" message={speech.error} /> : null}
            <View style={[styles.transcriptBox, { backgroundColor: colors.background, borderColor: colors.border, borderRadius: radii.md }]}>
              <Text style={[styles.body, { color: speech.transcript ? colors.textPrimary : colors.textMuted }]}>
                {speech.transcript || 'Your transcript will appear here.'}
              </Text>
            </View>
            <View style={styles.voiceActions}>
              <Pressable
                disabled={speech.status === 'processing'}
                onPress={speech.isListening ? speech.stop : () => {
                  speech.clear();
                  speech.start();
                }}
                style={[
                  styles.secondaryAction,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    opacity: speech.status === 'processing' ? 0.55 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                  {speech.isListening ? 'Stop listening' : speech.status === 'processing' ? 'Processing…' : 'Retry'}
                </Text>
              </Pressable>
              <Pressable
                onPress={applyTranscript}
                disabled={!speech.transcript || speech.isListening}
                style={[
                  styles.primaryAction,
                  { backgroundColor: colors.accent, borderRadius: radii.md, opacity: speech.transcript && !speech.isListening ? 1 : 0.55 },
                ]}
              >
                <Text style={[styles.primaryButtonText, { color: colors.onMint }]}>Use transcript</Text>
              </Pressable>
            </View>
            <Pressable onPress={closeVoiceInput} style={styles.manualLink}>
              <Text style={[styles.secondaryButtonText, { color: colors.textSecondary }]}>Edit manually instead</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorContent: { flex: 1, justifyContent: 'center', gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerCopy: { flex: 1, gap: 3 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  input: { borderWidth: 1, paddingHorizontal: 13, paddingVertical: 11, fontSize: 15 },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  choiceText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  voiceButton: { alignSelf: 'flex-start', borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  primaryAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  secondaryAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, paddingHorizontal: 10 },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButtonText: { fontSize: 14, fontWeight: '800' },
  secondaryButtonText: { fontSize: 13, fontWeight: '700' },
  summaryCard: { alignItems: 'center', gap: 12, borderWidth: 1, padding: 22 },
  progressTrack: { height: 6, overflow: 'hidden' },
  progressFill: { height: '100%' },
  summaryMetrics: { alignSelf: 'stretch', gap: 10, marginTop: 8 },
  summaryMetric: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  summaryMetricValue: { fontSize: 13, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  summaryTitle: { fontSize: 15, fontWeight: '700' },
  summaryAmount: { fontSize: 32, fontWeight: '900' },
  secondaryButton: { alignSelf: 'stretch', minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderWidth: 1, marginTop: 8 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  voiceSheet: { alignItems: 'center', gap: 12, borderWidth: 1, padding: 20 },
  transcriptBox: { alignSelf: 'stretch', minHeight: 74, borderWidth: 1, justifyContent: 'center', padding: 12 },
  voiceActions: { alignSelf: 'stretch', flexDirection: 'row', gap: 8 },
  manualLink: { padding: 8 },
});
