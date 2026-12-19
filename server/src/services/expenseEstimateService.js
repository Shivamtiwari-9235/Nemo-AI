const AppError = require('../utils/AppError');

const ESTIMATE_COLUMNS = 'id, user_id, category, monthly_amount, created_at, updated_at';

async function listExpenseEstimates(supabase, userId) {
  const { data, error } = await supabase
    .from('expense_estimates')
    .select(ESTIMATE_COLUMNS)
    .eq('user_id', userId)
    .order('category', { ascending: true });

  if (error) {
    throw new AppError('Failed to fetch expense estimates', 500, 'EXPENSE_ESTIMATE_FETCH_ERROR');
  }
  return data || [];
}

async function createExpenseEstimate(supabase, userId, payload) {
  const { data, error } = await supabase
    .from('expense_estimates')
    .insert({
      user_id: userId,
      category: payload.category,
      monthly_amount: payload.monthly_amount,
    })
    .select(ESTIMATE_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new AppError(
        `An expense estimate for category "${payload.category}" already exists`,
        409,
        'DUPLICATE_EXPENSE_ESTIMATE_CATEGORY'
      );
    }
    throw new AppError('Failed to create expense estimate', 500, 'EXPENSE_ESTIMATE_CREATE_ERROR');
  }
  return data;
}

async function updateExpenseEstimate(supabase, userId, estimateId, updates) {
  const { data, error } = await supabase
    .from('expense_estimates')
    .update(updates)
    .eq('id', estimateId)
    .eq('user_id', userId)
    .select(ESTIMATE_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      throw new AppError(
        'An expense estimate for this category already exists',
        409,
        'DUPLICATE_EXPENSE_ESTIMATE_CATEGORY'
      );
    }
    throw new AppError('Failed to update expense estimate', 500, 'EXPENSE_ESTIMATE_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Expense estimate not found', 404, 'EXPENSE_ESTIMATE_NOT_FOUND');
  }
  return data;
}

async function deleteExpenseEstimate(supabase, userId, estimateId) {
  const { data, error } = await supabase
    .from('expense_estimates')
    .delete()
    .eq('id', estimateId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to delete expense estimate', 500, 'EXPENSE_ESTIMATE_DELETE_ERROR');
  }
  if (!data) {
    throw new AppError('Expense estimate not found', 404, 'EXPENSE_ESTIMATE_NOT_FOUND');
  }
  return { deleted: true, id: data.id };
}

module.exports = {
  listExpenseEstimates,
  createExpenseEstimate,
  updateExpenseEstimate,
  deleteExpenseEstimate,
};
