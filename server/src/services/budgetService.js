const AppError = require('../utils/AppError');

const BUDGET_COLUMNS = 'id, user_id, month_year, category, limit_amount, created_at, updated_at';

async function listBudgets(supabase, userId, filters = {}) {
  let query = supabase
    .from('budgets')
    .select(BUDGET_COLUMNS)
    .eq('user_id', userId);

  if (filters.month_year) query = query.eq('month_year', filters.month_year);
  if (filters.category) query = query.eq('category', filters.category);

  query = query
    .order('month_year', { ascending: false })
    .order('category', { ascending: true });

  const { data, error } = await query;
  if (error) {
    throw new AppError('Failed to fetch budgets', 500, 'BUDGET_FETCH_ERROR');
  }
  return data || [];
}

async function createBudget(supabase, userId, payload) {
  const { data, error } = await supabase
    .from('budgets')
    .insert({
      user_id: userId,
      month_year: payload.month_year,
      category: payload.category,
      limit_amount: payload.limit_amount,
    })
    .select(BUDGET_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new AppError(
        `A budget for "${payload.category}" in ${payload.month_year} already exists`,
        409,
        'DUPLICATE_BUDGET'
      );
    }
    if (error.code === '23514') {
      throw new AppError('Budget violates month, category, or limit constraints', 400, 'BUDGET_CONSTRAINT_ERROR');
    }
    throw new AppError('Failed to create budget', 500, 'BUDGET_CREATE_ERROR');
  }
  return data;
}

async function updateBudget(supabase, userId, budgetId, updates) {
  const { data, error } = await supabase
    .from('budgets')
    .update(updates)
    .eq('id', budgetId)
    .eq('user_id', userId)
    .select(BUDGET_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      throw new AppError(
        'A budget for this category and month already exists',
        409,
        'DUPLICATE_BUDGET'
      );
    }
    if (error.code === '23514') {
      throw new AppError('Budget violates month, category, or limit constraints', 400, 'BUDGET_CONSTRAINT_ERROR');
    }
    throw new AppError('Failed to update budget', 500, 'BUDGET_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Budget not found', 404, 'BUDGET_NOT_FOUND');
  }
  return data;
}

async function deleteBudget(supabase, userId, budgetId) {
  const { data, error } = await supabase
    .from('budgets')
    .delete()
    .eq('id', budgetId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to delete budget', 500, 'BUDGET_DELETE_ERROR');
  }
  if (!data) {
    throw new AppError('Budget not found', 404, 'BUDGET_NOT_FOUND');
  }
  return { deleted: true, id: data.id };
}

module.exports = {
  BUDGET_COLUMNS,
  listBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
};
