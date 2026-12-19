const AppError = require('../utils/AppError');

const INCOME_COLUMNS = 'id, user_id, source_name, category, amount, frequency, is_primary, is_estimate, created_at, updated_at';

async function listIncomes(supabase, userId) {
  const { data, error } = await supabase
    .from('income_sources')
    .select(INCOME_COLUMNS)
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) {
    throw new AppError('Failed to fetch income sources', 500, 'INCOME_FETCH_ERROR');
  }
  return data || [];
}

async function getPrimaryIncomeId(supabase, userId) {
  const { data, error } = await supabase
    .from('income_sources')
    .select('id')
    .eq('user_id', userId)
    .eq('is_primary', true)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to check existing primary income source', 500, 'INCOME_PRIMARY_CHECK_ERROR');
  }
  return data ? data.id : null;
}

async function restorePrimaryIncome(supabase, userId, previousPrimaryId) {
  if (!previousPrimaryId) return;
  try {
    await supabase
      .from('income_sources')
      .update({ is_primary: true })
      .eq('id', previousPrimaryId)
      .eq('user_id', userId);
  } catch (_err) {
    // Best-effort rollback only; idx_income_sources_one_primary still prevents duplicate primaries.
  }
}

async function unsetPrimaryIncome(supabase, userId, primaryId) {
  const { error } = await supabase
    .from('income_sources')
    .update({ is_primary: false })
    .eq('id', primaryId)
    .eq('user_id', userId);

  if (error) {
    throw new AppError('Failed to update existing primary income source', 500, 'INCOME_PRIMARY_RESET_ERROR');
  }
}

/**
 * NOTE ON ATOMICITY:
 * Because no PostgreSQL RPC exists for primary-income switching in 001_initial_schema.sql,
 * this sequence is NOT database-atomic under concurrent requests. It verifies ownership
 * first, records the previous primary ID, and performs a best-effort compensating rollback
 * if the subsequent insert/update fails. idx_income_sources_one_primary enforces at most
 * one primary row per user at the database layer.
 */
async function createIncome(supabase, userId, payload) {
  let previousPrimaryId = null;

  if (payload.is_primary === true) {
    previousPrimaryId = await getPrimaryIncomeId(supabase, userId);
    if (previousPrimaryId) {
      await unsetPrimaryIncome(supabase, userId, previousPrimaryId);
    }
  }

  const { data, error } = await supabase
    .from('income_sources')
    .insert({
      user_id: userId,
      source_name: payload.source_name,
      category: payload.category,
      amount: payload.amount,
      frequency: payload.frequency,
      is_primary: payload.is_primary,
      is_estimate: payload.is_estimate,
    })
    .select(INCOME_COLUMNS)
    .single();

  if (error) {
    if (previousPrimaryId) {
      await restorePrimaryIncome(supabase, userId, previousPrimaryId);
    }
    if (error.code === '23505') {
      throw new AppError('Only one primary income source is allowed per user', 409, 'PRIMARY_INCOME_CONFLICT');
    }
    throw new AppError('Failed to create income source', 500, 'INCOME_CREATE_ERROR');
  }
  return data;
}

async function updateIncome(supabase, userId, incomeId, updates) {
  let previousPrimaryId = null;

  if (updates.is_primary === true) {
    // Verify the target record exists and belongs to this user BEFORE unsetting existing primary
    const { data: target, error: targetError } = await supabase
      .from('income_sources')
      .select('id, is_primary')
      .eq('id', incomeId)
      .eq('user_id', userId)
      .maybeSingle();

    if (targetError) {
      throw new AppError('Failed to verify target income source', 500, 'INCOME_FETCH_ERROR');
    }
    if (!target) {
      throw new AppError('Income source not found', 404, 'INCOME_NOT_FOUND');
    }

    if (!target.is_primary) {
      previousPrimaryId = await getPrimaryIncomeId(supabase, userId);
      if (previousPrimaryId && previousPrimaryId !== incomeId) {
        await unsetPrimaryIncome(supabase, userId, previousPrimaryId);
      } else {
        previousPrimaryId = null;
      }
    }
  }

  const { data, error } = await supabase
    .from('income_sources')
    .update(updates)
    .eq('id', incomeId)
    .eq('user_id', userId)
    .select(INCOME_COLUMNS)
    .maybeSingle();

  if (error) {
    if (previousPrimaryId) {
      await restorePrimaryIncome(supabase, userId, previousPrimaryId);
    }
    if (error.code === '23505') {
      throw new AppError('Only one primary income source is allowed per user', 409, 'PRIMARY_INCOME_CONFLICT');
    }
    throw new AppError('Failed to update income source', 500, 'INCOME_UPDATE_ERROR');
  }
  if (!data) {
    if (previousPrimaryId) {
      await restorePrimaryIncome(supabase, userId, previousPrimaryId);
    }
    throw new AppError('Income source not found', 404, 'INCOME_NOT_FOUND');
  }
  return data;
}

async function deleteIncome(supabase, userId, incomeId) {
  const { data, error } = await supabase
    .from('income_sources')
    .delete()
    .eq('id', incomeId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to delete income source', 500, 'INCOME_DELETE_ERROR');
  }
  if (!data) {
    throw new AppError('Income source not found', 404, 'INCOME_NOT_FOUND');
  }
  return { deleted: true, id: data.id };
}

module.exports = {
  listIncomes,
  createIncome,
  updateIncome,
  deleteIncome,
};
