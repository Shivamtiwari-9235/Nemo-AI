const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const { validateIncomeCreate, validateIncomeUpdate } = require('../validators/phase2Validators');
const { listIncomes, createIncome, updateIncome, deleteIncome } = require('../services/incomeService');

const getIncomes = asyncHandler(async (req, res) => {
  const items = await listIncomes(req.supabase, req.user.id);
  return sendSuccess(res, items);
});

const postIncome = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateIncomeCreate(cleanBody);
  const item = await createIncome(req.supabase, req.user.id, payload);
  return sendSuccess(res, item, 201);
});

const patchIncome = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateIncomeUpdate(cleanBody);
  const item = await updateIncome(req.supabase, req.user.id, req.params.id, updates);
  return sendSuccess(res, item);
});

const removeIncome = asyncHandler(async (req, res) => {
  const result = await deleteIncome(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getIncomes,
  postIncome,
  patchIncome,
  removeIncome,
};
