const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { validateSignupPayload, validateLoginPayload } = require('../validators/phase2Validators');
const { signupUser, loginUser, logoutUser } = require('../services/authService');
const { getProfile } = require('../services/profileService');

const signup = asyncHandler(async (req, res) => {
  const payload = validateSignupPayload(req.body);
  const result = await signupUser(payload);
  return sendSuccess(res, result, 201);
});

const login = asyncHandler(async (req, res) => {
  const payload = validateLoginPayload(req.body);
  const result = await loginUser(payload);
  return sendSuccess(res, result, 200);
});

const logout = asyncHandler(async (req, res) => {
  const result = await logoutUser(req.supabase);
  return sendSuccess(res, result, 200);
});

const getMe = asyncHandler(async (req, res) => {
  let profile = null;
  try {
    const fullProfile = await getProfile(req.supabase, req.user.id);
    profile = {
      id: fullProfile.id,
      full_name: fullProfile.full_name,
      currency: fullProfile.currency,
      onboarding_completed: fullProfile.onboarding_completed,
      onboarding_sections_done: fullProfile.onboarding_sections_done,
    };
  } catch (err) {
    if (err.code !== 'PROFILE_NOT_FOUND') {
      throw err;
    }
  }

  return sendSuccess(res, {
    user: req.user,
    profile,
  });
});

module.exports = {
  signup,
  login,
  logout,
  getMe,
};
