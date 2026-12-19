const INCOME_CATEGORIES = [
  'salary',
  'business',
  'freelance',
  'investments',
  'allowance',
  'other',
];

const INCOME_FREQUENCIES = [
  'monthly',
  'biweekly',
  'weekly',
  'annual',
  'one_time',
];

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

const BUDGET_CATEGORIES = [
  'overall',
  ...EXPENSE_CATEGORIES,
];

const TRANSACTION_TYPES = [
  'income',
  'expense',
];

const TRANSACTION_SOURCES = [
  'manual',
  'bank_statement',
];

const SAVINGS_GOAL_STATUSES = [
  'active',
  'completed',
];

const COMMITMENT_TYPES = [
  'debt_repayment',
  'other_commitment',
];

const COMMITMENT_FREQUENCIES = [
  'monthly',
  'biweekly',
  'weekly',
  'annual',
];

const PROFILE_UPDATABLE_FIELDS = [
  'full_name',
  'age_range',
  'employment_status',
  'occupation',
  'currency',
  'financial_goals',
  'financial_challenges',
  'notification_prefs',
];

const ONBOARDING_SECTION_KEYS = [
  'personal',
  'income',
  'expenses',
  'commitments',
  'goals',
  'statement',
];

const NOTIFICATION_PREF_KEYS = [
  'budget_reminders',
  'savings_reminders',
  'spending_alerts',
  'monthly_summary',
];

module.exports = {
  INCOME_CATEGORIES,
  INCOME_FREQUENCIES,
  EXPENSE_CATEGORIES,
  BUDGET_CATEGORIES,
  TRANSACTION_TYPES,
  TRANSACTION_SOURCES,
  SAVINGS_GOAL_STATUSES,
  COMMITMENT_TYPES,
  COMMITMENT_FREQUENCIES,
  PROFILE_UPDATABLE_FIELDS,
  ONBOARDING_SECTION_KEYS,
  NOTIFICATION_PREF_KEYS,
};
