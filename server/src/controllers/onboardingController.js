const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const { validateOnboardingProgressUpdate } = require('../validators/phase2Validators');
const { getOnboardingProgress, updateOnboardingProgress } = require('../services/onboardingService');

const getProgress = asyncHandler(async (req, res) => {
  const progress = await getOnboardingProgress(req.supabase, req.user.id);
  return sendSuccess(res, progress);
});

const patchProgress = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateOnboardingProgressUpdate(cleanBody);
  const progress = await updateOnboardingProgress(req.supabase, req.user.id, payload);
  return sendSuccess(res, progress);
});

module.exports = {
  getProgress,
  patchProgress,
};
