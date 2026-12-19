export const SETUP_TASKS = [
  { key: 'missing_profile', label: 'Complete your profile', tab: 'Me' },
  {
    key: 'missing_financial_snapshot',
    label: 'Add your savings & debt snapshot',
    tab: 'Me',
  },
  {
    key: 'missing_income',
    label: 'Add your income',
    tab: 'Money',
    params: { addTransaction: 'income' },
  },
  {
    key: 'missing_expense_estimates',
    label: 'Tell Nemo your usual monthly expenses',
    tab: 'Money',
  },
  {
    key: 'missing_actual_transactions',
    label: 'Record your first expense',
    tab: 'Money',
    params: { addTransaction: 'expense' },
  },
  {
    key: 'missing_budgets',
    label: 'Set a monthly budget',
    tab: 'Money',
    params: { initialSegment: 'budgets' },
  },
  { key: 'missing_goals', label: 'Create a savings goal', tab: 'Goals' },
];

export function getSetupTasks(dataGaps) {
  if (!Array.isArray(dataGaps)) return [];
  const gaps = new Set(dataGaps);
  return SETUP_TASKS.filter((task) => gaps.has(task.key));
}

export function hasNoActualTransactions(dataGaps) {
  return Array.isArray(dataGaps) && dataGaps.includes('missing_actual_transactions');
}
