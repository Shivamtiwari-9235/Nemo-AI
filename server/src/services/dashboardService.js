const { getProfile } = require('./profileService');
const { getFinancialSnapshot } = require('./financialSnapshotService');
const { listIncomes } = require('./incomeService');
const { listExpenseEstimates } = require('./expenseEstimateService');
const { listCommitments } = require('./commitmentService');
const { listBudgets } = require('./budgetService');
const { listSavingsGoals } = require('./savingsGoalService');
const { listTransactionsInDateRange } = require('./transactionService');
const { getMonthDateRange } = require('../validators/phase3Validators');
const { getTrendsDateRange } = require('../validators/phase4Validators');
const {
  buildSnapshotSummary,
  buildIncomeSummary,
  buildExpensesSummary,
  buildCommitmentsSummary,
  buildDerivedMetrics,
  buildBudgetsSummary,
  buildSavingsGoalsSummary,
  buildProvenanceBreakdown,
  buildDataGaps,
  buildMonthlyTrends,
  stripInternalMinorFields,
} = require('./financeCalculatorService');

async function getOptionalProfile(supabase, userId) {
  try {
    return await getProfile(supabase, userId);
  } catch (err) {
    if (err.code === 'PROFILE_NOT_FOUND') return null;
    throw err;
  }
}

async function getOptionalSnapshot(supabase, userId) {
  try {
    return await getFinancialSnapshot(supabase, userId);
  } catch (err) {
    if (err.code === 'SNAPSHOT_NOT_FOUND') return null;
    throw err;
  }
}

function getRecentTransactions(transactions = [], limit = 5) {
  return [...transactions]
    .sort((a, b) => {
      if (a.transaction_date !== b.transaction_date) {
        return a.transaction_date < b.transaction_date ? 1 : -1;
      }
      if (a.created_at !== b.created_at) {
        return a.created_at < b.created_at ? 1 : -1;
      }
      if (a.id !== b.id) {
        return a.id < b.id ? 1 : -1;
      }
      return 0;
    })
    .slice(0, limit);
}

async function getDashboard(supabase, userId, monthYear) {
  const { startDate, endDate } = getMonthDateRange(monthYear);

  const [
    profile,
    snapshot,
    incomes,
    expenseEstimates,
    commitments,
    transactions,
    budgets,
    goals,
  ] = await Promise.all([
    getOptionalProfile(supabase, userId),
    getOptionalSnapshot(supabase, userId),
    listIncomes(supabase, userId),
    listExpenseEstimates(supabase, userId),
    listCommitments(supabase, userId),
    listTransactionsInDateRange(supabase, userId, startDate, endDate),
    listBudgets(supabase, userId, { month_year: monthYear }),
    listSavingsGoals(supabase, userId),
  ]);

  const incomeSummary = buildIncomeSummary(transactions, incomes);
  const expensesSummary = buildExpensesSummary(transactions, expenseEstimates);
  const commitmentsSummary = buildCommitmentsSummary(commitments);
  const derivedMetrics = buildDerivedMetrics(incomeSummary, expensesSummary);
  const budgetsSummary = buildBudgetsSummary(
    monthYear,
    budgets,
    expensesSummary._minor.actualByCategory,
    expensesSummary._minor.actualTotalMinor
  );
  const goalsSummary = buildSavingsGoalsSummary(goals);
  const dataGaps = buildDataGaps({
    profile,
    snapshot,
    incomeSummary,
    expensesSummary,
    budgets,
    goals,
    transactions,
  });

  return {
    month_year: monthYear,
    currency: profile ? profile.currency : null,
    snapshot: buildSnapshotSummary(snapshot),
    monthly_income: stripInternalMinorFields(incomeSummary),
    monthly_expenses: stripInternalMinorFields(expensesSummary),
    recurring_commitments: commitmentsSummary,
    derived_metrics: derivedMetrics,
    budgets: budgetsSummary,
    savings_goals: goalsSummary,
    recent_transactions: getRecentTransactions(transactions, 5),
    data_gaps: dataGaps,
  };
}

async function getDashboardSummary(supabase, userId, monthYear) {
  const { startDate, endDate } = getMonthDateRange(monthYear);

  const [profile, incomes, expenseEstimates, commitments, transactions] = await Promise.all([
    getOptionalProfile(supabase, userId),
    listIncomes(supabase, userId),
    listExpenseEstimates(supabase, userId),
    listCommitments(supabase, userId),
    listTransactionsInDateRange(supabase, userId, startDate, endDate),
  ]);

  const incomeSummary = buildIncomeSummary(transactions, incomes);
  const expensesSummary = buildExpensesSummary(transactions, expenseEstimates);

  return {
    month_year: monthYear,
    currency: profile ? profile.currency : null,
    monthly_income: stripInternalMinorFields(incomeSummary),
    monthly_expenses: stripInternalMinorFields(expensesSummary),
    recurring_commitments: buildCommitmentsSummary(commitments),
    derived_metrics: buildDerivedMetrics(incomeSummary, expensesSummary),
    provenance_breakdown: buildProvenanceBreakdown(transactions),
  };
}

async function getDashboardBudgets(supabase, userId, monthYear) {
  const { startDate, endDate } = getMonthDateRange(monthYear);

  const [budgets, transactions] = await Promise.all([
    listBudgets(supabase, userId, { month_year: monthYear }),
    listTransactionsInDateRange(supabase, userId, startDate, endDate),
  ]);

  const expensesSummary = buildExpensesSummary(transactions, []);
  return buildBudgetsSummary(
    monthYear,
    budgets,
    expensesSummary._minor.actualByCategory,
    expensesSummary._minor.actualTotalMinor
  );
}

async function getDashboardGoals(supabase, userId, filters = {}) {
  const goals = await listSavingsGoals(supabase, userId, filters);
  return buildSavingsGoalsSummary(goals);
}

async function getDashboardCommitments(supabase, userId, monthYear) {
  const [commitments, snapshot] = await Promise.all([
    listCommitments(supabase, userId),
    getOptionalSnapshot(supabase, userId),
  ]);

  const snapshotSummary = buildSnapshotSummary(snapshot);
  return {
    month_year: monthYear,
    recurring_commitments: buildCommitmentsSummary(commitments),
    outstanding_debt_context: {
      basis: snapshotSummary.debt_basis,
      total_outstanding_debt: snapshotSummary.total_outstanding_debt,
      is_debt_estimate: snapshotSummary.is_debt_estimate,
      updated_at: snapshotSummary.updated_at,
    },
  };
}

async function getDashboardTrends(supabase, userId, endMonthYear, months) {
  const { monthYears, startDate, endDate } = getTrendsDateRange(endMonthYear, months);

  const [profile, transactions] = await Promise.all([
    getOptionalProfile(supabase, userId),
    listTransactionsInDateRange(supabase, userId, startDate, endDate),
  ]);

  return buildMonthlyTrends(
    endMonthYear,
    monthYears,
    transactions,
    profile ? profile.currency : null
  );
}

module.exports = {
  getDashboard,
  getDashboardSummary,
  getDashboardBudgets,
  getDashboardGoals,
  getDashboardCommitments,
  getDashboardTrends,
};
