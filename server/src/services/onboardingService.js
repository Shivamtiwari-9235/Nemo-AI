const AppError = require('../utils/AppError');

const PROGRESS_COLUMNS = 'onboarding_sections_done, onboarding_completed, updated_at';

async function getOnboardingProgress(supabase, userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROGRESS_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to fetch onboarding progress', 500, 'ONBOARDING_FETCH_ERROR');
  }
  if (!data) {
    throw new AppError('Profile not found', 404, 'PROFILE_NOT_FOUND');
  }
  return data;
}

/**
 * Updates onboarding section flags and/or onboarding_completed.
 * Never auto-completes onboarding simply because one section was submitted.
 */
async function updateOnboardingProgress(supabase, userId, { sectionUpdates, hasOnboardingCompleted, onboardingCompleted }) {
  const existing = await getOnboardingProgress(supabase, userId);

  const updates = {};
  if (Object.keys(sectionUpdates).length > 0) {
    updates.onboarding_sections_done = {
      ...(existing.onboarding_sections_done || {}),
      ...sectionUpdates,
    };
  }
  if (hasOnboardingCompleted) {
    updates.onboarding_completed = onboardingCompleted;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select(PROGRESS_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new AppError('Failed to update onboarding progress', 500, 'ONBOARDING_UPDATE_ERROR');
  }
  if (!data) {
    throw new AppError('Profile not found', 404, 'PROFILE_NOT_FOUND');
  }
  return data;
}

module.exports = {
  getOnboardingProgress,
  updateOnboardingProgress,
};
