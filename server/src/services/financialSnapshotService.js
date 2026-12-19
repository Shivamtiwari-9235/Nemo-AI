const AppError = require('../utils/AppError');

const SNAPSHOT_COLUMNS = 'user_id, current_savings_balance, total_outstanding_debt, is_savings_estimate, is_debt_estimate, updated_at';

async function getFinancialSnapshot(supabase, userId) {
  const { data, error } = await supabase
    .from('financial_snapshots')
    .select(SNAPSHOT_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to fetch financial snapshot', 500, 'SNAPSHOT_FETCH_ERROR');
  }
  if (!data) {
    throw new AppError('Financial snapshot not found', 404, 'SNAPSHOT_NOT_FOUND');
  }
  return data;
}

async function createFinancialSnapshot(supabase, userId, payload) {
  const insertRow = {
    user_id: userId,
    current_savings_balance: payload.current_savings_balance ?? 0,
    total_outstanding_debt: payload.total_outstanding_debt ?? 0,
    is_savings_estimate: payload.is_savings_estimate ?? true,
    is_debt_estimate: payload.is_debt_estimate ?? true,
  };

  const { data, error } = await supabase
    .from('financial_snapshots')
    .insert(insertRow)
    .select(SNAPSHOT_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new AppError(
        'Financial snapshot already exists for this user; use PATCH /api/financial-snapshot',
        409,
        'SNAPSHOT_EXISTS'
      );
    }
    throw new AppError('Failed to create financial snapshot', 500, 'SNAPSHOT_CREATE_ERROR');
  }
  return data;
}

async function updateFinancialSnapshot(supabase, userId, updates) {
  const { data, error } = await supabase
    .from('financial_snapshots')
    .update(updates)
    .eq('user_id', userId)
    .select(SNAPSHOT_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to update financial snapshot', 500, 'SNAPSHOT_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Financial snapshot not found', 404, 'SNAPSHOT_NOT_FOUND');
  }
  return data;
}

module.exports = {
  getFinancialSnapshot,
  createFinancialSnapshot,
  updateFinancialSnapshot,
};
