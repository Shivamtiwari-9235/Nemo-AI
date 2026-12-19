const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateTransactionFilters,
  validateTransactionCreate,
  validateTransactionUpdate,
  hasAtMostTwoDecimals,
  validateTransactionUpdateForSource,
  resolveSavingsGoalStatus,
  validateBudgetCreate,
  validateBudgetUpdate,
  validateSavingsGoalCreate,
  validateSavingsGoalUpdate,
} = require('../src/validators/phase3Validators');
const {
  listTransactions,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} = require('../src/services/transactionService');
const { createBudget } = require('../src/services/budgetService');
const { createSavingsGoal, updateSavingsGoal } = require('../src/services/savingsGoalService');

test('transaction validators enforce positive amounts, 2-decimal precision, dates, category-by-type, and provenance safety', () => {
  const valid = validateTransactionCreate({
    type: 'expense',
    amount: 1250.5,
    category: 'groceries',
    description: 'Supermarket',
    transaction_date: '2026-12-17',
  });
  assert.equal(valid.amount, 1250.5);
  assert.equal(valid.source, undefined);

  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 0, category: 'groceries' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: -50, category: 'groceries' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 10.123, category: 'groceries' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 10000000000, category: 'groceries' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 100, category: 'salary' }));
  assert.throws(() => validateTransactionCreate({ type: 'income', amount: 100, category: 'housing' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 100, category: 'groceries', transaction_date: '2026-02-30' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 100, category: 'groceries', source: 'bank_statement' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 100, category: 'groceries', is_estimate: true }));
  assert.throws(() => validateTransactionUpdate({ statement_id: 'abc' }));
});

test('transaction filters handle month_year, date range, strict pagination, and reject invalid values', () => {
  const f = validateTransactionFilters({ month_year: '2026-12', type: 'expense', limit: '25', offset: '10' });
  assert.equal(f.startDate, '2026-12-01');
  assert.equal(f.endDate, '2026-12-31');
  assert.equal(f.limit, 25);
  assert.equal(f.offset, 10);

  assert.throws(() => validateTransactionFilters({ start_date: '2026-12-20', end_date: '2026-12-10' }));
  assert.throws(() => validateTransactionFilters({ month_year: '2026-13' }));
  assert.throws(() => validateTransactionFilters({ limit: '0' }));
  assert.throws(() => validateTransactionFilters({ limit: '250' }));
  assert.throws(() => validateTransactionFilters({ limit: 'abc' }));
  assert.throws(() => validateTransactionFilters({ offset: '-1' }));
});

test('validateTransactionUpdateForSource blocks immutable fields on bank_statement transactions', () => {
  assert.doesNotThrow(() => validateTransactionUpdateForSource('manual', { type: 'income', amount: 500, transaction_date: '2026-12-17' }));
  assert.doesNotThrow(() => validateTransactionUpdateForSource('bank_statement', { category: 'utilities', description: 'Power bill' }));
  assert.throws(
    () => validateTransactionUpdateForSource('bank_statement', { amount: 999 }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_STATEMENT_TRANSACTION_FIELD'
  );
  assert.throws(
    () => validateTransactionUpdateForSource('bank_statement', { type: 'income' }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_STATEMENT_TRANSACTION_FIELD'
  );
  assert.throws(
    () => validateTransactionUpdateForSource('bank_statement', { transaction_date: '2026-12-01' }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_STATEMENT_TRANSACTION_FIELD'
  );
});

test('listTransactions uses stable ordering with id tie-breaker', async () => {
  const orders = [];
  const mockSupabase = {
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        lte: () => chain,
        order: (col, opts) => {
          orders.push([col, opts.ascending]);
          return chain;
        },
        range: async () => ({ data: [], error: null, count: 0 }),
      };
      return chain;
    },
  };

  await listTransactions(mockSupabase, 'user-a', { limit: 20, offset: 0 });
  assert.deepEqual(orders, [
    ['transaction_date', false],
    ['created_at', false],
    ['id', false],
  ]);
});

test('transactionService enforces manual vs bank_statement update rules and omits provenance on insert', async () => {
  let insertedRow = null;
  let updatedRow = null;

  const mockManualSupabase = {
    from: () => ({
      insert: (row) => {
        insertedRow = row;
        return {
          select: () => ({
            single: async () => ({ data: { id: 'tx-1', ...row, source: 'manual' }, error: null }),
          }),
        };
      },
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: 'tx-1', user_id: 'user-a', source: 'manual', type: 'expense', category: 'groceries' },
              error: null,
            }),
          }),
        }),
      }),
    }),
  };

  await createTransaction(mockManualSupabase, 'user-a', {
    type: 'expense',
    amount: 500,
    category: 'groceries',
    description: 'Milk',
  });
  assert.equal('source' in insertedRow, false);
  assert.equal('statement_id' in insertedRow, false);
  assert.equal('statement_row_index' in insertedRow, false);

  await assert.rejects(
    () => updateTransaction(mockManualSupabase, 'user-a', 'tx-1', { category: 'salary' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );

  const mockStatementSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: 'tx-stmt-1',
                user_id: 'user-a',
                source: 'bank_statement',
                type: 'expense',
                amount: 1200,
                category: 'other',
                description: 'RAW BANK DESC',
                transaction_date: '2026-12-05',
              },
              error: null,
            }),
          }),
        }),
      }),
      update: (vals) => {
        updatedRow = vals;
        return {
          eq: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: { id: 'tx-stmt-1', ...vals }, error: null }),
              }),
            }),
          }),
        };
      },
    }),
  };

  await assert.rejects(
    () => updateTransaction(mockStatementSupabase, 'user-a', 'tx-stmt-1', { amount: 1500 }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_STATEMENT_TRANSACTION_FIELD'
  );

  await updateTransaction(mockStatementSupabase, 'user-a', 'tx-stmt-1', {
    category: 'groceries',
    description: 'Local grocery store',
  });
  assert.deepEqual(updatedRow, {
    category: 'groceries',
    description: 'Local grocery store',
  });
});

test('budget validators and duplicate conflict mapping', async () => {
  const valid = validateBudgetCreate({ month_year: '2026-12', category: 'overall', limit_amount: 30000 });
  assert.equal(valid.category, 'overall');
  assert.throws(() => validateBudgetCreate({ month_year: '2026-12', category: 'salary', limit_amount: 100 }));
  assert.throws(() => validateBudgetCreate({ month_year: '2026-00', limit_amount: 100 }));
  assert.throws(() => validateBudgetCreate({ month_year: '2026-12', limit_amount: 10.555 }));
  assert.throws(() => validateBudgetUpdate({}));

  const mockDup = {
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: null, error: { code: '23505' } }),
        }),
      }),
    }),
  };

  await assert.rejects(
    () => createBudget(mockDup, 'user-a', valid),
    (err) => err.statusCode === 409 && err.code === 'DUPLICATE_BUDGET'
  );
});

test('savings goal validators and strict status consistency checks', async () => {
  const valid = validateSavingsGoalCreate({ title: 'Emergency Fund', target_amount: 50000, current_amount: 10000 });
  assert.equal(valid.status, 'active');

  assert.throws(
    () => validateSavingsGoalCreate({ title: 'Emergency Fund', target_amount: 50000, current_amount: 10000, status: 'completed' }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_GOAL_STATUS_TRANSITION'
  );
  assert.throws(
    () => validateSavingsGoalCreate({ title: 'Emergency Fund', target_amount: 50000, current_amount: 50000, status: 'active' }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_GOAL_STATUS_TRANSITION'
  );
  assert.equal(resolveSavingsGoalStatus(50000, 50000, undefined), 'completed');
  assert.equal(resolveSavingsGoalStatus(49999.99, 50000, undefined), 'active');

  assert.throws(() => validateSavingsGoalCreate({ title: '  ', target_amount: 5000 }));
  assert.throws(() => validateSavingsGoalCreate({ title: 'Car', target_amount: 0 }));
  assert.throws(() => validateSavingsGoalUpdate({}));

  let savedUpdates = null;
  const mockSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: 'g-1', user_id: 'user-a', title: 'Trip', target_amount: 20000, current_amount: 15000, status: 'active' },
              error: null,
            }),
          }),
        }),
      }),
      update: (vals) => {
        savedUpdates = vals;
        return {
          eq: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: { id: 'g-1', ...vals }, error: null }),
              }),
            }),
          }),
        };
      },
    }),
  };

  await updateSavingsGoal(mockSupabase, 'user-a', 'g-1', { current_amount: 20000 });
  assert.equal(savedUpdates.status, 'completed');

  await assert.rejects(
    () => updateSavingsGoal(mockSupabase, 'user-a', 'g-1', { status: 'completed' }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_GOAL_STATUS_TRANSITION'
  );

  await assert.rejects(
    () => updateSavingsGoal(mockSupabase, 'user-a', 'g-1', { current_amount: 25000, status: 'active' }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_GOAL_STATUS_TRANSITION'
  );

  // Also ensure createSavingsGoal enforces status consistency at the service layer
  await assert.rejects(
    () => createSavingsGoal(mockSupabase, 'user-a', { title: 'Trip', target_amount: 1000, current_amount: 100, target_date: null, status: 'completed' }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_GOAL_STATUS_TRANSITION'
  );
});

test('decimal precision validation accepts up to 2 decimals and rejects >2 decimals or scientific notation', () => {
  assert.equal(hasAtMostTwoDecimals(10.1), true);
  assert.equal(hasAtMostTwoDecimals('10.10'), true);
  assert.equal(hasAtMostTwoDecimals(0.01), true);
  assert.equal(hasAtMostTwoDecimals(9999999999.99), true);
  assert.equal(hasAtMostTwoDecimals('9999999999.99'), true);

  assert.equal(hasAtMostTwoDecimals(10.123), false);
  assert.equal(hasAtMostTwoDecimals(1.005), false);
  assert.equal(hasAtMostTwoDecimals(100.000000001), false);
  assert.equal(hasAtMostTwoDecimals('100.000000001'), false);
  assert.equal(hasAtMostTwoDecimals(1e-9), false);

  assert.equal(
    validateTransactionCreate({ type: 'expense', amount: '10.10', category: 'groceries' }).amount,
    10.1
  );
  assert.equal(
    validateTransactionCreate({ type: 'expense', amount: 0.01, category: 'groceries' }).amount,
    0.01
  );
  assert.equal(
    validateTransactionCreate({ type: 'expense', amount: 9999999999.99, category: 'groceries' }).amount,
    9999999999.99
  );
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 1.005, category: 'groceries' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: 100.000000001, category: 'groceries' }));
  assert.throws(() => validateTransactionCreate({ type: 'expense', amount: '100.000000001', category: 'groceries' }));
  assert.throws(() => validateBudgetCreate({ month_year: '2026-12', category: 'overall', limit_amount: 1e-9 }));
});

test('transactionService returns 404 when reading, updating, or deleting another user transaction', async () => {
  const mockOtherUserSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
      delete: () => ({
        eq: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
    }),
  };

  await assert.rejects(
    () => getTransactionById(mockOtherUserSupabase, 'user-a', 'user-b-tx-id'),
    (err) => err.statusCode === 404 && err.code === 'TRANSACTION_NOT_FOUND'
  );

  await assert.rejects(
    () => updateTransaction(mockOtherUserSupabase, 'user-a', 'user-b-tx-id', { description: 'Hijack' }),
    (err) => err.statusCode === 404 && err.code === 'TRANSACTION_NOT_FOUND'
  );

  await assert.rejects(
    () => deleteTransaction(mockOtherUserSupabase, 'user-a', 'user-b-tx-id'),
    (err) => err.statusCode === 404 && err.code === 'TRANSACTION_NOT_FOUND'
  );
});

test('transactionService rejects type and transaction_date changes on bank_statement transactions', async () => {
  let updatedRow = null;
  const mockStatementSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: 'tx-stmt-2',
                user_id: 'user-a',
                source: 'bank_statement',
                type: 'expense',
                amount: 850,
                category: 'other',
                description: 'POS PURCHASE',
                transaction_date: '2026-12-08',
              },
              error: null,
            }),
          }),
        }),
      }),
      update: (vals) => {
        updatedRow = vals;
        return {
          eq: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: { id: 'tx-stmt-2', ...vals }, error: null }),
              }),
            }),
          }),
        };
      },
    }),
  };

  await assert.rejects(
    () => updateTransaction(mockStatementSupabase, 'user-a', 'tx-stmt-2', { type: 'income' }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_STATEMENT_TRANSACTION_FIELD'
  );

  await assert.rejects(
    () => updateTransaction(mockStatementSupabase, 'user-a', 'tx-stmt-2', { transaction_date: '2026-12-01' }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_STATEMENT_TRANSACTION_FIELD'
  );

  await updateTransaction(mockStatementSupabase, 'user-a', 'tx-stmt-2', {
    category: 'shopping',
    description: 'Retail store',
  });
  assert.deepEqual(updatedRow, {
    category: 'shopping',
    description: 'Retail store',
  });
});
