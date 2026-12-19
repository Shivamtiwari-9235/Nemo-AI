const { EXPENSE_CATEGORIES } = require('../config/constants');

const NUMERIC_12_2_SIGNED_REGEX = /^([+-])?(\d{1,10})(?:\.(\d{1,2}))?$/;

/**
 * Converts a finite decimal string/number within NUMERIC(12,2) bounds
 * into exact signed BigInt minor units (e.g., "-1.25" -> -125n).
 */
function parseToMinorUnits(value) {
  if (value === null || value === undefined) {
    throw new Error('Cannot convert null or undefined to minor units');
  }
  const raw = typeof value === 'string' ? value.trim() : String(value).trim();
  const match = NUMERIC_12_2_SIGNED_REGEX.exec(raw);
  if (!match) {
    throw new Error(`Invalid monetary decimal for minor-unit conversion: ${raw}`);
  }
  const [, signSymbol, wholeStr, fracStr = ''] = match;
  const magnitude = BigInt(wholeStr) * 100n + BigInt(fracStr.padEnd(2, '0'));
  if (magnitude === 0n) return 0n;
  return signSymbol === '-' ? -magnitude : magnitude;
}

/**
 * Formats signed BigInt minor units back to a 2-decimal JS Number
 * (e.g., -125n -> -1.25, -5n -> -0.05, 0n -> 0).
 */
function fromMinorUnits(minor) {
  if (minor === 0n) return 0;
  const sign = minor < 0n ? '-' : '';
  const abs = minor < 0n ? -minor : minor;
  const whole = abs / 100n;
  const frac = String(abs % 100n).padStart(2, '0');
  return Number(`${sign}${whole}.${frac}`);
}

/**
 * Half-away-from-zero rational scaling for signed BigInt minor units.
 * Works symmetrically for positive and negative values:
 *   scaleMinorUnits(5n, 1n, 2n)   ->  3n
 *   scaleMinorUnits(-5n, 1n, 2n)  -> -3n
 */
function scaleMinorUnits(minor, numerator, denominator) {
  if (minor === 0n) return 0n;
  if (denominator <= 0n) {
    throw new Error('Denominator must be positive');
  }
  const sign = minor < 0n ? -1n : 1n;
  const abs = minor < 0n ? -minor : minor;
  const scaledAbs = (2n * abs * numerator + denominator) / (2n * denominator);
  return sign * scaledAbs;
}

/**
 * Computes (numerator / denominator) * 100 rounded to 2 decimal places
 * using half-away-from-zero BigInt arithmetic.
 */
function computePercent(numeratorMinor, denominatorMinor) {
  if (denominatorMinor === 0n) return null;
  // Scale by 10000 to get basis points (100.00% = 10000)
  const scaled = scaleMinorUnits(numeratorMinor, 10000n, denominatorMinor);
  return fromMinorUnits(scaled);
}

/**
 * Normalizes a recurring monetary amount to a monthly equivalent in minor units.
 * one_time returns 0n because it is not part of a recurring monthly baseline.
 */
function normalizeToMonthlyMinor(amountValue, frequency) {
  const minor = parseToMinorUnits(amountValue);
  switch (frequency) {
    case 'monthly':
      return scaleMinorUnits(minor, 1n, 1n);
    case 'biweekly':
      return scaleMinorUnits(minor, 26n, 12n);
    case 'weekly':
      return scaleMinorUnits(minor, 52n, 12n);
    case 'annual':
      return scaleMinorUnits(minor, 1n, 12n);
    case 'one_time':
      return 0n;
    default:
      throw new Error(`Unsupported frequency for normalization: ${frequency}`);
  }
}

function buildSnapshotSummary(snapshotRow) {
  if (!snapshotRow) {
    return {
      label: 'point_in_time_balance',
      savings_basis: 'none',
      debt_basis: 'none',
      current_savings_balance: null,
      total_outstanding_debt: null,
      is_savings_estimate: null,
      is_debt_estimate: null,
      updated_at: null,
    };
  }
  const savingsMinor = parseToMinorUnits(snapshotRow.current_savings_balance);
  const debtMinor = parseToMinorUnits(snapshotRow.total_outstanding_debt);
  return {
    label: 'point_in_time_balance',
    savings_basis: snapshotRow.is_savings_estimate ? 'estimated' : 'actual',
    debt_basis: snapshotRow.is_debt_estimate ? 'estimated' : 'actual',
    current_savings_balance: fromMinorUnits(savingsMinor),
    total_outstanding_debt: fromMinorUnits(debtMinor),
    is_savings_estimate: Boolean(snapshotRow.is_savings_estimate),
    is_debt_estimate: Boolean(snapshotRow.is_debt_estimate),
    updated_at: snapshotRow.updated_at || null,
  };
}

function buildIncomeSummary(transactions = [], incomeSources = []) {
  let actualCount = 0;
  let actualTotalMinor = 0n;

  for (const tx of transactions) {
    if (tx.type !== 'income') continue;
    actualCount += 1;
    actualTotalMinor += parseToMinorUnits(tx.amount);
  }

  let recurringCount = 0;
  let recurringBaselineMinor = 0n;
  let oneTimeCount = 0;
  let oneTimeTotalMinor = 0n;

  for (const src of incomeSources) {
    if (src.frequency === 'one_time') {
      oneTimeCount += 1;
      oneTimeTotalMinor += parseToMinorUnits(src.amount);
    } else {
      recurringCount += 1;
      recurringBaselineMinor += normalizeToMonthlyMinor(src.amount, src.frequency);
    }
  }

  let primaryBasis = 'none';
  if (actualCount > 0) {
    primaryBasis = 'actual';
  } else if (recurringCount > 0) {
    primaryBasis = 'estimated';
  }

  return {
    primary_basis: primaryBasis,
    actual: {
      basis: 'actual',
      record_count: actualCount,
      total: fromMinorUnits(actualTotalMinor),
    },
    estimated: {
      basis: 'estimated',
      recurring_record_count: recurringCount,
      monthly_baseline: fromMinorUnits(recurringBaselineMinor),
      one_time_record_count: oneTimeCount,
      one_time_total: fromMinorUnits(oneTimeTotalMinor),
    },
    _minor: {
      actualTotalMinor,
      recurringBaselineMinor,
    },
  };
}

function buildExpensesSummary(transactions = [], expenseEstimates = []) {
  let actualCount = 0;
  let actualTotalMinor = 0n;
  const actualByCategory = new Map();
  const actualCountByCategory = new Map();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const minor = parseToMinorUnits(tx.amount);
    actualCount += 1;
    actualTotalMinor += minor;
    actualByCategory.set(tx.category, (actualByCategory.get(tx.category) || 0n) + minor);
    actualCountByCategory.set(tx.category, (actualCountByCategory.get(tx.category) || 0) + 1);
  }

  const estimateByCategory = new Map();
  let estimateTotalMinor = 0n;
  for (const est of expenseEstimates) {
    const minor = parseToMinorUnits(est.monthly_amount);
    estimateByCategory.set(est.category, minor);
    estimateTotalMinor += minor;
  }

  const byCategory = [];
  for (const category of EXPENSE_CATEGORIES) {
    const catActualMinor = actualByCategory.get(category) || 0n;
    const catActualCount = actualCountByCategory.get(category) || 0;
    const hasEstimate = estimateByCategory.has(category);
    const catEstimateMinor = hasEstimate ? estimateByCategory.get(category) : null;

    if (catActualCount === 0 && !hasEstimate) {
      continue;
    }

    byCategory.push({
      category,
      actual_total: fromMinorUnits(catActualMinor),
      actual_record_count: catActualCount,
      estimated_monthly_amount: hasEstimate ? fromMinorUnits(catEstimateMinor) : null,
      variance_vs_estimate: hasEstimate ? fromMinorUnits(catActualMinor - catEstimateMinor) : null,
      share_of_actual_percent: actualTotalMinor > 0n
        ? computePercent(catActualMinor, actualTotalMinor)
        : null,
    });
  }

  let primaryBasis = 'none';
  if (actualCount > 0) {
    primaryBasis = 'actual';
  } else if (expenseEstimates.length > 0) {
    primaryBasis = 'estimated';
  }

  return {
    primary_basis: primaryBasis,
    actual: {
      basis: 'actual',
      record_count: actualCount,
      total: fromMinorUnits(actualTotalMinor),
    },
    estimated: {
      basis: 'estimated',
      record_count: expenseEstimates.length,
      monthly_baseline: fromMinorUnits(estimateTotalMinor),
    },
    by_category: byCategory,
    _minor: {
      actualTotalMinor,
      estimateTotalMinor,
      actualByCategory,
    },
  };
}

function buildCommitmentsSummary(commitments = []) {
  let debtMinor = 0n;
  let otherMinor = 0n;

  const items = commitments.map((row) => {
    const rawMinor = parseToMinorUnits(row.amount);
    const monthlyMinor = normalizeToMonthlyMinor(row.amount, row.frequency);
    if (row.commitment_type === 'debt_repayment') {
      debtMinor += monthlyMinor;
    } else {
      otherMinor += monthlyMinor;
    }
    return {
      id: row.id,
      commitment_type: row.commitment_type,
      label: row.label,
      amount: fromMinorUnits(rawMinor),
      frequency: row.frequency,
      monthly_equivalent: fromMinorUnits(monthlyMinor),
      is_estimate: Boolean(row.is_estimate),
    };
  });

  const totalMinor = debtMinor + otherMinor;

  return {
    basis: 'estimated',
    role: 'reference_monthly_obligations',
    subtracted_from_cash_flow: false,
    reconciled_with_actuals: false,
    reconciled_with_estimates: false,
    record_count: commitments.length,
    monthly_total: fromMinorUnits(totalMinor),
    debt_repayment_total: fromMinorUnits(debtMinor),
    other_commitment_total: fromMinorUnits(otherMinor),
    items,
  };
}

function buildDerivedMetrics(incomeSummary, expensesSummary) {
  const actualIncomeMinor = incomeSummary._minor.actualTotalMinor;
  const actualExpenseMinor = expensesSummary._minor.actualTotalMinor;
  const estIncomeMinor = incomeSummary._minor.recurringBaselineMinor;
  const estExpenseMinor = expensesSummary._minor.estimateTotalMinor;

  const netActualMinor = actualIncomeMinor - actualExpenseMinor;
  const netEstimatedMinor = estIncomeMinor - estExpenseMinor;

  const actualSavingsRate = actualIncomeMinor > 0n
    ? computePercent(netActualMinor, actualIncomeMinor)
    : null;
  const estimatedSavingsRate = estIncomeMinor > 0n
    ? computePercent(netEstimatedMinor, estIncomeMinor)
    : null;

  return {
    basis: 'calculated',
    net_actual_cash_flow: fromMinorUnits(netActualMinor),
    actual_savings_rate_percent: actualSavingsRate,
    estimated_net_cash_flow: fromMinorUnits(netEstimatedMinor),
    estimated_savings_rate_percent: estimatedSavingsRate,
    cash_flow_note:
      'Monthly cash flow is distinct from financial_snapshots.current_savings_balance and excludes un-reconciled recurring_commitments.',
  };
}

function buildBudgetsSummary(monthYear, budgetRows = [], actualByCategoryMap = new Map(), actualExpenseTotalMinor = 0n) {
  let overall = null;
  const categories = [];
  let categoryAllocatedMinor = 0n;

  for (const row of budgetRows) {
    const limitMinor = parseToMinorUnits(row.limit_amount);
    if (row.category === 'overall') {
      const remainingMinor = limitMinor - actualExpenseTotalMinor;
      overall = {
        id: row.id,
        category: 'overall',
        limit_amount: fromMinorUnits(limitMinor),
        spent_amount: fromMinorUnits(actualExpenseTotalMinor),
        remaining_amount: fromMinorUnits(remainingMinor),
        utilization_percent: limitMinor > 0n ? computePercent(actualExpenseTotalMinor, limitMinor) : null,
        is_over_budget: actualExpenseTotalMinor > limitMinor,
      };
    } else {
      const spentMinor = actualByCategoryMap.get(row.category) || 0n;
      const remainingMinor = limitMinor - spentMinor;
      categoryAllocatedMinor += limitMinor;
      categories.push({
        id: row.id,
        category: row.category,
        limit_amount: fromMinorUnits(limitMinor),
        spent_amount: fromMinorUnits(spentMinor),
        remaining_amount: fromMinorUnits(remainingMinor),
        utilization_percent: limitMinor > 0n ? computePercent(spentMinor, limitMinor) : null,
        is_over_budget: spentMinor > limitMinor,
      });
    }
  }

  return {
    month_year: monthYear,
    overall,
    categories,
    category_budget_total_allocated: fromMinorUnits(categoryAllocatedMinor),
  };
}

function buildSavingsGoalsSummary(goalRows = []) {
  let activeCount = 0;
  let completedCount = 0;
  let totalTargetMinor = 0n;
  let totalCurrentMinor = 0n;
  let totalRemainingMinor = 0n;

  const items = goalRows.map((goal) => {
    const targetMinor = parseToMinorUnits(goal.target_amount);
    const currentMinor = parseToMinorUnits(goal.current_amount);
    const remainingMinor = currentMinor >= targetMinor ? 0n : targetMinor - currentMinor;
    const rawProgress = targetMinor > 0n ? computePercent(currentMinor, targetMinor) : 0;
    const cappedProgress = rawProgress !== null ? Math.min(100, rawProgress) : 0;

    if (goal.status === 'completed') {
      completedCount += 1;
    } else {
      activeCount += 1;
    }

    totalTargetMinor += targetMinor;
    totalCurrentMinor += currentMinor;
    totalRemainingMinor += remainingMinor;

    return {
      id: goal.id,
      title: goal.title,
      target_amount: fromMinorUnits(targetMinor),
      current_amount: fromMinorUnits(currentMinor),
      remaining_amount: fromMinorUnits(remainingMinor),
      progress_percent: cappedProgress,
      is_overfunded: currentMinor > targetMinor,
      target_date: goal.target_date || null,
      status: goal.status,
    };
  });

  return {
    total_goals: goalRows.length,
    active_count: activeCount,
    completed_count: completedCount,
    total_target_amount: fromMinorUnits(totalTargetMinor),
    total_current_amount: fromMinorUnits(totalCurrentMinor),
    total_remaining_amount: fromMinorUnits(totalRemainingMinor),
    overall_progress_percent: totalTargetMinor > 0n
      ? computePercent(totalCurrentMinor, totalTargetMinor)
      : null,
    items,
  };
}

function buildProvenanceBreakdown(transactions = []) {
  let manualCount = 0;
  let bankStatementCount = 0;
  for (const tx of transactions) {
    if (tx.source === 'bank_statement') {
      bankStatementCount += 1;
    } else {
      manualCount += 1;
    }
  }
  return {
    manual_count: manualCount,
    bank_statement_count: bankStatementCount,
  };
}

function buildDataGaps({ profile, snapshot, incomeSummary, expensesSummary, budgets, goals, transactions }) {
  const gaps = [];
  if (!profile) gaps.push('missing_profile');
  if (!snapshot) gaps.push('missing_financial_snapshot');
  if (incomeSummary.estimated.recurring_record_count === 0 && incomeSummary.actual.record_count === 0) {
    gaps.push('missing_income');
  }
  if (expensesSummary.estimated.record_count === 0) {
    gaps.push('missing_expense_estimates');
  }
  if (transactions.length === 0) {
    gaps.push('missing_actual_transactions');
  }
  if (budgets.length === 0) {
    gaps.push('missing_budgets');
  }
  if (goals.length === 0) {
    gaps.push('missing_goals');
  }
  return gaps;
}

function buildMonthlyTrends(endMonthYear, monthYears = [], transactions = [], currency = null) {
  const buckets = new Map();
  for (const my of monthYears) {
    buckets.set(my, {
      month_year: my,
      incomeMinor: 0n,
      expenseMinor: 0n,
      transaction_count: 0,
    });
  }

  for (const tx of transactions) {
    if (typeof tx.transaction_date !== 'string' || tx.transaction_date.length < 7) continue;
    const my = tx.transaction_date.slice(0, 7);
    const bucket = buckets.get(my);
    if (!bucket) continue;
    const minor = parseToMinorUnits(tx.amount);
    bucket.transaction_count += 1;
    if (tx.type === 'income') {
      bucket.incomeMinor += minor;
    } else if (tx.type === 'expense') {
      bucket.expenseMinor += minor;
    }
  }

  let totalIncomeMinor = 0n;
  let totalExpenseMinor = 0n;
  let activeMonthsCount = 0;

  const series = monthYears.map((my) => {
    const b = buckets.get(my);
    const netMinor = b.incomeMinor - b.expenseMinor;
    const hasData = b.transaction_count > 0;
    if (hasData) activeMonthsCount += 1;
    totalIncomeMinor += b.incomeMinor;
    totalExpenseMinor += b.expenseMinor;
    return {
      month_year: my,
      income_total: fromMinorUnits(b.incomeMinor),
      expense_total: fromMinorUnits(b.expenseMinor),
      net_cash_flow: fromMinorUnits(netMinor),
      transaction_count: b.transaction_count,
      has_data: hasData,
    };
  });

  const windowCountBig = BigInt(monthYears.length);
  const totalNetMinor = totalIncomeMinor - totalExpenseMinor;

  const windowAverages = {
    basis: 'includes_zero_activity_months',
    denominator_months: monthYears.length,
    income: windowCountBig > 0n ? fromMinorUnits(scaleMinorUnits(totalIncomeMinor, 1n, windowCountBig)) : null,
    expense: windowCountBig > 0n ? fromMinorUnits(scaleMinorUnits(totalExpenseMinor, 1n, windowCountBig)) : null,
    net_cash_flow: windowCountBig > 0n ? fromMinorUnits(scaleMinorUnits(totalNetMinor, 1n, windowCountBig)) : null,
  };

  const activeCountBig = BigInt(activeMonthsCount);
  const activeMonthAverages = {
    basis: 'excludes_zero_activity_months',
    denominator_months: activeMonthsCount,
    income: activeCountBig > 0n ? fromMinorUnits(scaleMinorUnits(totalIncomeMinor, 1n, activeCountBig)) : null,
    expense: activeCountBig > 0n ? fromMinorUnits(scaleMinorUnits(totalExpenseMinor, 1n, activeCountBig)) : null,
    net_cash_flow: activeCountBig > 0n ? fromMinorUnits(scaleMinorUnits(totalNetMinor, 1n, activeCountBig)) : null,
  };

  return {
    end_month_year: endMonthYear,
    months: monthYears.length,
    currency,
    basis: 'actual',
    data_source_note:
      'Trends aggregate actual ledger transactions only (manual and confirmed bank_statement rows).',
    series,
    summary: {
      active_months_count: activeMonthsCount,
      window_averages: windowAverages,
      active_month_averages: activeMonthAverages,
    },
  };
}

function stripInternalMinorFields(summaryObj) {
  const { _minor, ...publicObj } = summaryObj;
  return publicObj;
}

module.exports = {
  parseToMinorUnits,
  fromMinorUnits,
  scaleMinorUnits,
  computePercent,
  normalizeToMonthlyMinor,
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
};
