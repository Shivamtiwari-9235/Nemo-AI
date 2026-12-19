const AppError = require('../utils/AppError');

const PROFILE_COLUMNS = [
  'id',
  'full_name',
  'age_range',
  'employment_status',
  'occupation',
  'currency',
  'financial_goals',
  'financial_challenges',
  'onboarding_sections_done',
  'onboarding_completed',
  'notification_prefs',
  'created_at',
  'updated_at',
].join(', ');

async function getProfile(supabase, userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to fetch profile', 500, 'PROFILE_FETCH_ERROR');
  }
  if (!data) {
    throw new AppError('Profile not found', 404, 'PROFILE_NOT_FOUND');
  }
  return data;
}

async function updateProfile(supabase, userId, updates) {
  let payload = { ...updates };

  // Merge notification_prefs with existing preferences so partial updates don't wipe other toggles
  if (updates.notification_prefs) {
    const existing = await getProfile(supabase, userId);
    payload.notification_prefs = {
      ...(existing.notification_prefs || {}),
      ...updates.notification_prefs,
    };
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to update profile', 500, 'PROFILE_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Profile not found', 404, 'PROFILE_NOT_FOUND');
  }
  return data;
}

module.exports = {
  PROFILE_COLUMNS,
  getProfile,
  updateProfile,
};
