const AppError = require('../utils/AppError');
const { resolveSavingsGoalStatus } = require('../validators/phase3Validators');

const SAVINGS_GOAL_COLUMNS = 'id, user_id, title, target_amount, current_amount, target_date, status, created_at, updated_at';

async function listSavingsGoals(supabase, userId, filters = {}) {
  let query = supabase
    .from('savings_goals')
    .select(SAVINGS_GOAL_COLUMNS)
    .eq('user_id', userId);

  if (filters.status) query = query.eq('status', filters.status);

  query = query
    .order('status', { ascending: true })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  const { data, error } = await query;
  if (error) {
    throw new AppError('Failed to fetch savings goals', 500, 'GOAL_FETCH_ERROR');
  }
  return data || [];
}

async function getSavingsGoalById(supabase, userId, goalId) {
  const { data, error } = await supabase
    .from('savings_goals')
    .select(SAVINGS_GOAL_COLUMNS)
    .eq('id', goalId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to fetch savings goal', 500, 'GOAL_FETCH_ERROR');
  }
  if (!data) {
    throw new AppError('Savings goal not found', 404, 'GOAL_NOT_FOUND');
  }
  return data;
}

async function createSavingsGoal(supabase, userId, payload) {
  const status = resolveSavingsGoalStatus(
    payload.current_amount,
    payload.target_amount,
    payload.status
  );

  const { data, error } = await supabase
    .from('savings_goals')
    .insert({
      user_id: userId,
      title: payload.title,
      target_amount: payload.target_amount,
      current_amount: payload.current_amount,
      target_date: payload.target_date,
      status,
    })
    .select(SAVINGS_GOAL_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23514') {
      throw new AppError('Savings goal violates amount, title, or status constraints', 400, 'GOAL_CONSTRAINT_ERROR');
    }
    throw new AppError('Failed to create savings goal', 500, 'GOAL_CREATE_ERROR');
  }
  return data;
}

async function updateSavingsGoal(supabase, userId, goalId, updates) {
  const existing = await getSavingsGoalById(supabase, userId, goalId);

  const mergedUpdates = { ...updates };
  const effectiveTarget = mergedUpdates.target_amount ?? Number(existing.target_amount);
  const effectiveCurrent = mergedUpdates.current_amount ?? Number(existing.current_amount);

  mergedUpdates.status = resolveSavingsGoalStatus(
    effectiveCurrent,
    effectiveTarget,
    mergedUpdates.status
  );

  const { data, error } = await supabase
    .from('savings_goals')
    .update(mergedUpdates)
    .eq('id', goalId)
    .eq('user_id', userId)
    .select(SAVINGS_GOAL_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === '23514') {
      throw new AppError('Savings goal violates amount, title, or status constraints', 400, 'GOAL_CONSTRAINT_ERROR');
    }
    throw new AppError('Failed to update savings goal', 500, 'GOAL_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Savings goal not found', 404, 'GOAL_NOT_FOUND');
  }
  return data;
}

async function deleteSavingsGoal(supabase, userId, goalId) {
  const { data, error } = await supabase
    .from('savings_goals')
    .delete()
    .eq('id', goalId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to delete savings goal', 500, 'GOAL_DELETE_ERROR');
  }
  if (!data) {
    throw new AppError('Savings goal not found', 404, 'GOAL_NOT_FOUND');
  }
  return { deleted: true, id: data.id };
}

module.exports = {
  SAVINGS_GOAL_COLUMNS,
  listSavingsGoals,
  getSavingsGoalById,
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
};
