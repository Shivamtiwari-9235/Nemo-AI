const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const {
  validateExpenseEstimateCreate,
  validateExpenseEstimateUpdate,
} = require('../validators/phase2Validators');
const {
  listExpenseEstimates,
  createExpenseEstimate,
  updateExpenseEstimate,
  deleteExpenseEstimate,
} = require('../services/expenseEstimateService');

const getEstimates = asyncHandler(async (req, res) => {
  const items = await listExpenseEstimates(req.supabase, req.user.id);
  return sendSuccess(res, items);
});

const postEstimate = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateExpenseEstimateCreate(cleanBody);
  const item = await createExpenseEstimate(req.supabase, req.user.id, payload);
  return sendSuccess(res, item, 201);
});

const patchEstimate = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateExpenseEstimateUpdate(cleanBody);
  const item = await updateExpenseEstimate(req.supabase, req.user.id, req.params.id, updates);
  return sendSuccess(res, item);
});

const removeEstimate = asyncHandler(async (req, res) => {
  const result = await deleteExpenseEstimate(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getEstimates,
  postEstimate,
  patchEstimate,
  removeEstimate,
};
