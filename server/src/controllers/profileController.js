const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const { validateProfileUpdate } = require('../validators/phase2Validators');
const { getProfile, updateProfile } = require('../services/profileService');

const fetchProfile = asyncHandler(async (req, res) => {
  const profile = await getProfile(req.supabase, req.user.id);
  return sendSuccess(res, profile);
});

const patchProfile = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateProfileUpdate(cleanBody);
  const profile = await updateProfile(req.supabase, req.user.id, updates);
  return sendSuccess(res, profile);
});

module.exports = {
  fetchProfile,
  patchProfile,
};
