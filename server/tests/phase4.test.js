const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseToMinorUnits,
  fromMinorUnits,
  scaleMinorUnits,
  computePercent,
  buildSnapshotSummary,
  buildIncomeSummary,
  buildExpensesSummary,
  buildCommitmentsSummary,
  buildDerivedMetrics,
  buildBudgetsSummary,
  buildSavingsGoalsSummary,
  buildDataGaps,
  buildMonthlyTrends,
} = require('../src/services/financeCalculatorService');
const { listTransactionsInDateRange } = require('../src/services/transactionService');
const {
  validateMonthYearParam,
  validateTrendsQuery,
  listConsecutiveMonthYears,
} = require('../src/validators/phase4Validators');

test('sign-safe BigInt minor-unit conversion and half-away-from-zero rounding', () => {
  assert.equal(parseToMinorUnits('1.25'), 125n);
  assert.equal(parseToMinorUnits('-1.25'), -125n);
  assert.equal(parseToMinorUnits('-0.05'), -5n);
  assert.equal(parseToMinorUnits('-0.00'), 0n);
  assert.equal(parseToMinorUnits(0), 0n);
  assert.equal(parseToMinorUnits('9999999999.99'), 999999999999n);
  assert.equal(parseToMinorUnits('-9999999999.99'), -999999999999n);

  assert.equal(fromMinorUnits(-125n), -1.25);
  assert.equal(fromMinorUnits(-5n), -0.05);
  assert.equal(fromMinorUnits(0n), 0);
  assert.equal(fromMinorUnits(999999999999n), 9999999999.99);

  assert.equal(scaleMinorUnits(5n, 1n, 2n), 3n);
  assert.equal(scaleMinorUnits(-5n, 1n, 2n), -3n);
  assert.equal(scaleMinorUnits(10000n, 1n, 12n), 833n);
  assert.equal(scaleMinorUnits(-10000n, 1n, 12n), -833n);
  assert.equal(computePercent(2500n, 0n), null);
});

test('snapshot provenance keeps savings_basis and debt_basis independent', () => {
  const mixed = buildSnapshotSummary({
    current_savings_balance: '12000.00',
    total_outstanding_debt: '8500.00',
    is_savings_estimate: true,
    is_debt_estimate: false,
    updated_at: '2026-12-10T09:15:00.000Z',
  });
  assert.equal(mixed.savings_basis, 'estimated');
  assert.equal(mixed.debt_basis, 'actual');
  assert.equal('basis' in mixed, false);

  const missing = buildSnapshotSummary(null);
  assert.equal(missing.savings_basis, 'none');
  assert.equal(missing.debt_basis, 'none');
  assert.equal(missing.current_savings_balance, null);
  assert.equal(missing.total_outstanding_debt, null);
});

test('category variance and share_of_actual_percent handle missing estimates and zero totals cleanly', () => {
  const withMissingEstimate = buildExpensesSummary(
    [
      { type: 'expense', category: 'utilities', amount: '400.00' },
      { type: 'expense', category: 'groceries', amount: '600.00' },
    ],
    [{ category: 'groceries', monthly_amount: '500.00' }]
  );
  const utilities = withMissingEstimate.by_category.find((c) => c.category === 'utilities');
  assert.equal(utilities.estimated_monthly_amount, null);
  assert.equal(utilities.variance_vs_estimate, null);
  assert.equal(utilities.share_of_actual_percent, 40);

  const groceries = withMissingEstimate.by_category.find((c) => c.category === 'groceries');
  assert.equal(groceries.variance_vs_estimate, 100);

  const zeroActual = buildExpensesSummary(
    [],
    [{ category: 'housing', monthly_amount: '1500.00' }]
  );
  assert.equal(zeroActual.primary_basis, 'estimated');
  assert.equal(zeroActual.actual.record_count, 0);
  assert.equal(zeroActual.by_category[0].share_of_actual_percent, null);
});

test('budgets compute negative remaining cleanly and never double-count overall with categories', () => {
  const actualByCat = new Map([['groceries', 75050n], ['housing', 150000n]]);
  const result = buildBudgetsSummary(
    '2026-12',
    [
      { id: 'b-overall', category: 'overall', limit_amount: '3000.00' },
      { id: 'b-groceries', category: 'groceries', limit_amount: '600.00' },
    ],
    actualByCat,
    225050n
  );

  assert.equal(result.overall.remaining_amount, 749.5);
  assert.equal(result.overall.is_over_budget, false);
  assert.equal(result.categories[0].remaining_amount, -150.5);
  assert.equal(result.categories[0].utilization_percent, 125.08);
  assert.equal(result.categories[0].is_over_budget, true);
  assert.equal(result.category_budget_total_allocated, 600);
});

test('recurring commitments never subtract from actual or estimated cash flow, and available_balance is absent', () => {
  const income = buildIncomeSummary(
    [{ type: 'income', amount: '4500.00' }],
    [{ amount: '4800.00', frequency: 'monthly' }]
  );
  const expenses = buildExpensesSummary(
    [{ type: 'expense', category: 'housing', amount: '1500.00' }],
    [{ category: 'housing', monthly_amount: '1500.00' }]
  );
  const commitments = buildCommitmentsSummary([
    { id: 'c1', commitment_type: 'debt_repayment', label: 'Loan', amount: '1000.00', frequency: 'monthly', is_estimate: true },
    { id: 'c2', commitment_type: 'other_commitment', label: 'Rent', amount: '1500.00', frequency: 'monthly', is_estimate: true },
  ]);
  const derived = buildDerivedMetrics(income, expenses);

  assert.equal(income.primary_basis, 'actual');
  assert.equal(income.estimated.monthly_baseline, 4800);
  assert.equal(commitments.subtracted_from_cash_flow, false);
  assert.equal(commitments.reconciled_with_actuals, false);
  assert.equal(commitments.reconciled_with_estimates, false);
  assert.equal(derived.net_actual_cash_flow, 3000);
  assert.equal(derived.estimated_net_cash_flow, 3300);
  assert.equal('available_balance' in derived, false);
});

test('missing profile and zero actual transactions produce explicit data_gaps without hardcoded currency', () => {
  const income = buildIncomeSummary([], []);
  const expenses = buildExpensesSummary([], []);
  const gaps = buildDataGaps({
    profile: null,
    snapshot: null,
    incomeSummary: income,
    expensesSummary: expenses,
    budgets: [],
    goals: [],
    transactions: [],
  });
  assert.equal(gaps.includes('missing_profile'), true);
  assert.equal(gaps.includes('missing_financial_snapshot'), true);
  assert.equal(gaps.includes('missing_income'), true);
  assert.equal(gaps.includes('missing_actual_transactions'), true);

  const trends = buildMonthlyTrends('2026-12', ['2026-10', '2026-11', '2026-12'], [], null);
  assert.equal(trends.currency, null);
  assert.equal(trends.summary.active_month_averages.income, null);
  assert.equal(trends.summary.window_averages.income, 0);
});

test('trends aggregate actuals only with separately labelled window vs active-month averages', () => {
  const monthYears = listConsecutiveMonthYears('2026-12', 3);
  assert.deepEqual(monthYears, ['2026-10', '2026-11', '2026-12']);

  const trends = buildMonthlyTrends(
    '2026-12',
    monthYears,
    [
      { type: 'income', amount: '4200.00', transaction_date: '2026-11-01' },
      { type: 'expense', amount: '2500.00', transaction_date: '2026-11-10' },
      { type: 'income', amount: '4500.00', transaction_date: '2026-12-01' },
      { type: 'expense', amount: '2650.50', transaction_date: '2026-12-05' },
    ],
    'USD'
  );

  assert.equal(trends.basis, 'actual');
  assert.equal(trends.summary.active_months_count, 2);
  assert.equal(trends.summary.window_averages.basis, 'includes_zero_activity_months');
  assert.equal(trends.summary.window_averages.income, 2900);
  assert.equal(trends.summary.active_month_averages.basis, 'excludes_zero_activity_months');
  assert.equal(trends.summary.active_month_averages.income, 4350);
  assert.equal(trends.summary.active_month_averages.expense, 2575.25);
});

test('keyset pagination fetches 1250 rows across 3 chunks and enforces maxRows cap', async () => {
  const dataset = Array.from({ length: 1250 }, (_, idx) => ({
    id: `tx-${String(idx).padStart(4, '0')}`,
    transaction_date: '2026-12-01',
    created_at: `2026-12-01T00:00:${String(idx % 60).padStart(2, '0')}Z`,
    type: 'expense',
    amount: '1.00',
  }));

  let fetchCalls = 0;
  const mockSupabase = {
    from: () => {
      const state = { startIdx: 0, limit: 500 };
      const chain = {
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        lte: () => chain,
        or: () => {
          state.startIdx = fetchCalls * 500;
          return chain;
        },
        order: () => chain,
        limit: async (n) => {
          state.limit = n;
          const start = fetchCalls * 500;
          fetchCalls += 1;
          return { data: dataset.slice(start, start + n), error: null };
        },
      };
      return chain;
    },
  };

  const rows = await listTransactionsInDateRange(mockSupabase, 'user-a', '2026-12-01', '2026-12-31', {
    pageSize: 500,
    maxRows: 50000,
  });
  assert.equal(rows.length, 1250);
  assert.equal(fetchCalls, 3);

  fetchCalls = 0;
  await assert.rejects(
    () =>
      listTransactionsInDateRange(mockSupabase, 'user-a', '2026-12-01', '2026-12-31', {
        pageSize: 500,
        maxRows: 900,
      }),
    (err) => err.statusCode === 413 && err.code === 'AGGREGATION_LIMIT_EXCEEDED'
  );
});

test('phase4 validators reject malformed month_year and out-of-range months', () => {
  assert.equal(validateMonthYearParam('2026-12'), '2026-12');
  assert.throws(() => validateMonthYearParam('2026-13'));
  assert.throws(() => validateTrendsQuery({ month_year: '2026-12', months: '0' }));
  assert.throws(() => validateTrendsQuery({ month_year: '2026-12', months: '13' }));
  assert.deepEqual(validateTrendsQuery({ month_year: '2026-12', months: '6' }), {
    endMonthYear: '2026-12',
    months: 6,
  });
});

test('savings goal summary caps individual progress at 100 while flagging overfunded', () => {
  const summary = buildSavingsGoalsSummary([
    { id: 'g1', title: 'Laptop', target_amount: '1000.00', current_amount: '1200.00', target_date: null, status: 'completed' },
  ]);
  assert.equal(summary.items[0].progress_percent, 100);
  assert.equal(summary.items[0].remaining_amount, 0);
  assert.equal(summary.items[0].is_overfunded, true);
  assert.equal(summary.completed_count, 1);
});
