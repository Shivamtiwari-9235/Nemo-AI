const AppError = require('../utils/AppError');

const COMMITMENT_COLUMNS = 'id, user_id, commitment_type, label, amount, frequency, is_estimate, created_at, updated_at';

async function listCommitments(supabase, userId) {
  const { data, error } = await supabase
    .from('recurring_commitments')
    .select(COMMITMENT_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new AppError('Failed to fetch recurring commitments', 500, 'COMMITMENT_FETCH_ERROR');
  }
  return data || [];
}

async function createCommitment(supabase, userId, payload) {
  const { data, error } = await supabase
    .from('recurring_commitments')
    .insert({
      user_id: userId,
      commitment_type: payload.commitment_type,
      label: payload.label,
      amount: payload.amount,
      frequency: payload.frequency,
      is_estimate: payload.is_estimate,
    })
    .select(COMMITMENT_COLUMNS)
    .single();

  if (error) {
    throw new AppError('Failed to create recurring commitment', 500, 'COMMITMENT_CREATE_ERROR');
  }
  return data;
}

async function updateCommitment(supabase, userId, commitmentId, updates) {
  const { data, error } = await supabase
    .from('recurring_commitments')
    .update(updates)
    .eq('id', commitmentId)
    .eq('user_id', userId)
    .select(COMMITMENT_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to update recurring commitment', 500, 'COMMITMENT_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Recurring commitment not found', 404, 'COMMITMENT_NOT_FOUND');
  }
  return data;
}

async function deleteCommitment(supabase, userId, commitmentId) {
  const { data, error } = await supabase
    .from('recurring_commitments')
    .delete()
    .eq('id', commitmentId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to delete recurring commitment', 500, 'COMMITMENT_DELETE_ERROR');
  }
  if (!data) {
    throw new AppError('Recurring commitment not found', 404, 'COMMITMENT_NOT_FOUND');
  }
  return { deleted: true, id: data.id };
}

module.exports = {
  listCommitments,
  createCommitment,
  updateCommitment,
  deleteCommitment,
};
