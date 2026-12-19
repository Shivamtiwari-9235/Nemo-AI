const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const {
  validateBudgetFilters,
  validateBudgetCreate,
  validateBudgetUpdate,
} = require('../validators/phase3Validators');
const {
  listBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
} = require('../services/budgetService');

const getBudgets = asyncHandler(async (req, res) => {
  const filters = validateBudgetFilters(req.query);
  const items = await listBudgets(req.supabase, req.user.id, filters);
  return sendSuccess(res, items);
});

const postBudget = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateBudgetCreate(cleanBody);
  const item = await createBudget(req.supabase, req.user.id, payload);
  return sendSuccess(res, item, 201);
});

const putBudget = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateBudgetUpdate(cleanBody);
  const item = await updateBudget(req.supabase, req.user.id, req.params.id, updates);
  return sendSuccess(res, item);
});

const removeBudget = asyncHandler(async (req, res) => {
  const result = await deleteBudget(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getBudgets,
  postBudget,
  putBudget,
  removeBudget,
};
