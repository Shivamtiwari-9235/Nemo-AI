const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const {
  validateSavingsGoalFilters,
  validateSavingsGoalCreate,
  validateSavingsGoalUpdate,
} = require('../validators/phase3Validators');
const {
  listSavingsGoals,
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
} = require('../services/savingsGoalService');

const getGoals = asyncHandler(async (req, res) => {
  const filters = validateSavingsGoalFilters(req.query);
  const items = await listSavingsGoals(req.supabase, req.user.id, filters);
  return sendSuccess(res, items);
});

const postGoal = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateSavingsGoalCreate(cleanBody);
  const item = await createSavingsGoal(req.supabase, req.user.id, payload);
  return sendSuccess(res, item, 201);
});

const putGoal = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateSavingsGoalUpdate(cleanBody);
  const item = await updateSavingsGoal(req.supabase, req.user.id, req.params.id, updates);
  return sendSuccess(res, item);
});

const removeGoal = asyncHandler(async (req, res) => {
  const result = await deleteSavingsGoal(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getGoals,
  postGoal,
  putGoal,
  removeGoal,
};
