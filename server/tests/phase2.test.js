const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateSignupPayload,
  validateLoginPayload,
  validateProfileUpdate,
  validateIncomeCreate,
  validateIncomeUpdate,
  validateExpenseEstimateCreate,
  validateFinancialSnapshotPayload,
  validateCommitmentCreate,
  validateOnboardingProgressUpdate,
} = require('../src/validators/phase2Validators');
const { updateOnboardingProgress } = require('../src/services/onboardingService');
const { createIncome, updateIncome, deleteIncome } = require('../src/services/incomeService');
const { signupUser, loginUser } = require('../src/services/authService');

test('auth validators accept valid payloads and reject invalid email/password', () => {
  const ok = validateSignupPayload({
    email: 'USER@Example.com',
    password: 'StrongPassword1!',
    full_name: ' Test User ',
  });
  assert.equal(ok.email, 'user@example.com');
  assert.equal(ok.full_name, 'Test User');

  assert.throws(() => validateSignupPayload({ email: 'bad', password: 'StrongPassword1!' }));
  assert.throws(() => validateSignupPayload({ email: 'a@b.com', password: 'short' }));
  assert.throws(() => validateLoginPayload({ email: 'a@b.com', password: '' }));
});

test('authService maps duplicate signup and invalid login cleanly', async () => {
  await assert.rejects(
    () =>
      signupUser(
        { email: 'dup@example.com', password: 'StrongPassword1!', full_name: 'Dup' },
        {
          getAnonClient: () => ({
            auth: {
              signUp: async () => ({
                data: { user: { id: 'u1', identities: [] }, session: null },
                error: null,
              }),
            },
          }),
        }
      ),
    (err) => err.statusCode === 409 && err.code === 'EMAIL_EXISTS'
  );

  await assert.rejects(
    () =>
      loginUser(
        { email: 'a@b.com', password: 'wrong' },
        {
          getAnonClient: () => ({
            auth: {
              signInWithPassword: async () => ({
                data: { user: null, session: null },
                error: { status: 400, message: 'Invalid login credentials' },
              }),
            },
          }),
        }
      ),
    (err) => err.statusCode === 401 && err.code === 'INVALID_CREDENTIALS'
  );
});

test('authService logs sanitized development diagnostics and rejects incomplete login responses', async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalConsoleError = console.error;
  const logged = [];
  process.env.NODE_ENV = 'development';
  console.error = (...args) => logged.push(args);

  const getClientWithSignIn = (signInWithPassword) => ({
    auth: { signInWithPassword },
  });

  try {
    const upstreamError = Object.assign(new Error('upstream auth failure'), {
      name: 'AuthApiError',
      status: 503,
      code: 'unexpected_failure',
      cause: Object.assign(new Error('connection reset'), { code: 'ECONNRESET' }),
    });
    await assert.rejects(
      () => loginUser(
        { email: 'a@b.com', password: 'not-a-real-password' },
        { getAnonClient: () => getClientWithSignIn(async () => ({ data: null, error: upstreamError })) }
      ),
      (err) => err.statusCode === 500 && err.code === 'AUTH_SERVICE_ERROR'
    );
    assert.deepEqual(logged[0], [{
      context: 'login',
      name: 'AuthApiError',
      status: 503,
      code: 'unexpected_failure',
      message: 'upstream auth failure',
      causeCode: 'ECONNRESET',
      causeMessage: 'connection reset',
    }]);

    await assert.rejects(
      () => loginUser(
        { email: 'a@b.com', password: 'not-a-real-password' },
        { getAnonClient: () => getClientWithSignIn(async () => ({ data: null, error: null })) }
      ),
      (err) => err.statusCode === 502 && err.code === 'AUTH_SERVICE_INVALID_RESPONSE'
    );
    assert.equal(logged[1][0].context, 'login');
    assert.equal(logged[1][0].code, 'AUTH_SERVICE_INVALID_RESPONSE');

    const networkError = Object.assign(new TypeError('fetch failed'), {
      cause: Object.assign(new Error('DNS lookup failed'), { code: 'ENOTFOUND' }),
    });
    await assert.rejects(
      () => loginUser(
        { email: 'a@b.com', password: 'not-a-real-password' },
        { getAnonClient: () => getClientWithSignIn(async () => { throw networkError; }) }
      ),
      (err) => err === networkError
    );
    assert.deepEqual(logged[2], [{
      context: 'login',
      name: 'TypeError',
      status: undefined,
      code: undefined,
      message: 'fetch failed',
      causeCode: 'ENOTFOUND',
      causeMessage: 'DNS lookup failed',
    }]);

    const signupError = Object.assign(new TypeError('signup fetch failed'), {
      cause: Object.assign(new Error('connection timeout'), { code: 'ETIMEDOUT' }),
    });
    await assert.rejects(
      () => signupUser(
        { email: 'a@b.com', password: 'not-a-real-password', full_name: '' },
        { getAnonClient: () => ({ auth: { signUp: async () => { throw signupError; } } }) }
      ),
      (err) => err === signupError
    );
    assert.equal(logged[3][0].context, 'signup');
    assert.equal(logged[3][0].causeCode, 'ETIMEDOUT');

    process.env.NODE_ENV = 'production';
    await assert.rejects(
      () => loginUser(
        { email: 'a@b.com', password: 'not-a-real-password' },
        {
          getAnonClient: () => getClientWithSignIn(async () => ({
            data: null,
            error: { status: 400, message: 'Invalid login credentials' },
          })),
        }
      ),
      (err) => err.statusCode === 401 && err.code === 'INVALID_CREDENTIALS'
    );
    assert.equal(logged.length, 4);
  } finally {
    console.error = originalConsoleError;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});

test('profile validator ignores disallowed fields and validates allowed schema fields', () => {
  const valid = validateProfileUpdate({
    id: 'attacker-id',
    onboarding_completed: true,
    full_name: 'Shivam',
    currency: 'inr',
    financial_goals: ['Build savings'],
    notification_prefs: { budget_reminders: false },
  });
  assert.equal(valid.id, undefined);
  assert.equal(valid.onboarding_completed, undefined);
  assert.equal(valid.currency, 'INR');
  assert.deepEqual(valid.notification_prefs, { budget_reminders: false });

  assert.throws(() => validateProfileUpdate({ id: 'only-disallowed' }));
  assert.throws(() => validateProfileUpdate({ currency: 'US' }));
  assert.throws(() => validateProfileUpdate({ notification_prefs: { unknown_key: true } }));
});

test('income, estimate, snapshot and commitment validators enforce schema constraints', () => {
  const inc = validateIncomeCreate({
    source_name: 'Salary',
    category: 'salary',
    amount: 50000,
    frequency: 'monthly',
    is_primary: true,
  });
  assert.equal(inc.is_primary, true);
  assert.throws(() => validateIncomeCreate({ source_name: '  ', amount: 100 }));
  assert.throws(() => validateIncomeCreate({ source_name: 'Gig', amount: -1 }));
  assert.throws(() => validateIncomeCreate({ source_name: 'Gig', amount: 10, frequency: 'daily' }));
  assert.throws(() => validateIncomeUpdate({}));

  const est = validateExpenseEstimateCreate({ category: 'groceries', monthly_amount: 6000 });
  assert.equal(est.category, 'groceries');
  assert.throws(() => validateExpenseEstimateCreate({ category: 'invalid', monthly_amount: 100 }));

  const snap = validateFinancialSnapshotPayload({
    current_savings_balance: 25000,
    total_outstanding_debt: 10000,
  }, { requireAtLeastOne: true });
  assert.equal(snap.current_savings_balance, 25000);
  assert.throws(() => validateFinancialSnapshotPayload({}, { requireAtLeastOne: true }));

  const com = validateCommitmentCreate({
    commitment_type: 'debt_repayment',
    label: 'Education loan',
    amount: 4500,
    frequency: 'monthly',
  });
  assert.equal(com.commitment_type, 'debt_repayment');
  assert.throws(() => validateCommitmentCreate({ commitment_type: 'invalid', amount: 100 }));
});

test('incomeService enforces one-primary reset and user ownership filters', async () => {
  const calls = [];
  const mockSupabase = {
    from: (table) => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 'old-primary-id' }, error: null }),
          }),
        }),
      }),
      update: (vals) => {
        calls.push({ op: 'update', table, vals });
        const filters = {};
        const chain = {
          eq: (k, v) => { filters[k] = v; return chain; },
          neq: (k, v) => { filters[`neq_${k}`] = v; return chain; },
          select: () => chain,
          maybeSingle: async () => {
            calls.push({ op: 'update_exec', filters });
            return { data: null, error: null };
          },
          then: (resolve) => resolve({ error: null }),
        };
        return chain;
      },
      insert: (row) => {
        calls.push({ op: 'insert', row });
        return {
          select: () => ({
            single: async () => ({ data: { id: 'inc-1', ...row }, error: null }),
          }),
        };
      },
      delete: () => {
        const filters = {};
        const chain = {
          eq: (k, v) => { filters[k] = v; return chain; },
          select: () => chain,
          maybeSingle: async () => {
            calls.push({ op: 'delete_exec', filters });
            return { data: null, error: null };
          },
        };
        return chain;
      },
    }),
  };

  await createIncome(mockSupabase, 'user-a', {
    source_name: 'Main Job',
    category: 'salary',
    amount: 60000,
    frequency: 'monthly',
    is_primary: true,
    is_estimate: true,
  });
  assert.equal(calls[0].op, 'update');
  assert.equal(calls[0].vals.is_primary, false);
  assert.equal(calls[1].row.user_id, 'user-a');

  await assert.rejects(
    () => updateIncome(mockSupabase, 'user-a', 'other-users-id', { amount: 1 }),
    (err) => err.statusCode === 404
  );

  await assert.rejects(
    () => deleteIncome(mockSupabase, 'user-a', 'other-users-id'),
    (err) => err.statusCode === 404
  );
});

test('onboarding progress merges sections without auto-completing onboarding', async () => {
  const valid = validateOnboardingProgressUpdate({
    onboarding_sections_done: { personal: true },
  });
  assert.equal(valid.hasOnboardingCompleted, false);

  let savedUpdate = null;
  const mockSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              onboarding_sections_done: {
                personal: false,
                income: true,
                expenses: false,
                commitments: false,
                goals: false,
                statement: false,
              },
              onboarding_completed: false,
            },
            error: null,
          }),
        }),
      }),
      update: (vals) => {
        savedUpdate = vals;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({
                data: {
                  onboarding_sections_done: vals.onboarding_sections_done,
                  onboarding_completed: false,
                },
                error: null,
              }),
            }),
          }),
        };
      },
    }),
  };

  const result = await updateOnboardingProgress(mockSupabase, 'user-1', valid);
  assert.equal(result.onboarding_sections_done.personal, true);
  assert.equal(result.onboarding_sections_done.income, true);
  assert.equal(result.onboarding_completed, false);
  assert.equal(savedUpdate.onboarding_completed, undefined);
});

test('incomeService restores previous primary when createIncome fails and never unsets on 404 update', async () => {
  const restored = [];
  const mockFailInsert = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 'old-primary' }, error: null }),
          }),
        }),
      }),
      update: (vals) => ({
        eq: (k1, v1) => ({
          eq: () => {
            if (vals.is_primary === true) restored.push(v1);
            return Promise.resolve({ error: null });
          },
        }),
      }),
      insert: () => ({
        select: () => ({
          single: async () => ({ data: null, error: { code: '500', message: 'boom' } }),
        }),
      }),
    }),
  };

  await assert.rejects(
    () =>
      createIncome(mockFailInsert, 'user-a', {
        source_name: 'New Job',
        category: 'salary',
        amount: 70000,
        frequency: 'monthly',
        is_primary: true,
        is_estimate: true,
      }),
    (err) => err.statusCode === 500
  );
  assert.deepEqual(restored, ['old-primary']);

  let unsetCalled = false;
  const mockMissingTarget = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
      update: () => {
        unsetCalled = true;
        return { eq: () => ({ eq: () => Promise.resolve({ error: null }) }) };
      },
    }),
  };

  await assert.rejects(
    () => updateIncome(mockMissingTarget, 'user-a', 'nonexistent-id', { is_primary: true }),
    (err) => err.statusCode === 404
  );
  assert.equal(unsetCalled, false);
});

test('expenseEstimateService maps duplicate category 23505 to 409', async () => {
  const { createExpenseEstimate } = require('../src/services/expenseEstimateService');
  const mockSupabase = {
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: null, error: { code: '23505' } }),
        }),
      }),
    }),
  };

  await assert.rejects(
    () => createExpenseEstimate(mockSupabase, 'user-a', { category: 'housing', monthly_amount: 15000 }),
    (err) => err.statusCode === 409 && err.code === 'DUPLICATE_EXPENSE_ESTIMATE_CATEGORY'
  );
});

test('financialSnapshotService returns 404 when snapshot is missing', async () => {
  const { getFinancialSnapshot } = require('../src/services/financialSnapshotService');
  const mockSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  };

  await assert.rejects(
    () => getFinancialSnapshot(mockSupabase, 'user-a'),
    (err) => err.statusCode === 404 && err.code === 'SNAPSHOT_NOT_FOUND'
  );
});

test('profileService merges partial notification_prefs without wiping existing toggles', async () => {
  const { updateProfile } = require('../src/services/profileService');
  let capturedUpdate = null;
  const mockSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: 'user-a',
              notification_prefs: {
                budget_reminders: true,
                savings_reminders: true,
                spending_alerts: false,
                monthly_summary: true,
              },
            },
            error: null,
          }),
        }),
      }),
      update: (vals) => {
        capturedUpdate = vals;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: 'user-a', ...vals }, error: null }),
            }),
          }),
        };
      },
    }),
  };

  await updateProfile(mockSupabase, 'user-a', {
    notification_prefs: { budget_reminders: false },
  });
  assert.deepEqual(capturedUpdate.notification_prefs, {
    budget_reminders: false,
    savings_reminders: true,
    spending_alerts: false,
    monthly_summary: true,
  });
});

test('onboarding progress validator rejects unknown keys, non-booleans, and empty objects', () => {
  assert.throws(() => validateOnboardingProgressUpdate({}));
  assert.throws(() => validateOnboardingProgressUpdate({ onboarding_sections_done: { fake: true } }));
  assert.throws(() => validateOnboardingProgressUpdate({ onboarding_sections_done: { personal: 'yes' } }));
  assert.throws(() => validateOnboardingProgressUpdate({ onboarding_completed: 'true' }));
});