const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const {
  validateTransactionFilters,
  validateTransactionCreate,
  validateTransactionUpdate,
} = require('../validators/phase3Validators');
const {
  listTransactions,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} = require('../services/transactionService');

const getTransactions = asyncHandler(async (req, res) => {
  const filters = validateTransactionFilters(req.query);
  const result = await listTransactions(req.supabase, req.user.id, filters);
  return sendSuccess(res, result.items, 200, { pagination: result.pagination });
});

const getTransaction = asyncHandler(async (req, res) => {
  const item = await getTransactionById(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, item);
});

const postTransaction = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateTransactionCreate(cleanBody);
  const item = await createTransaction(req.supabase, req.user.id, payload);
  return sendSuccess(res, item, 201);
});

const putTransaction = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateTransactionUpdate(cleanBody);
  const item = await updateTransaction(req.supabase, req.user.id, req.params.id, updates);
  return sendSuccess(res, item);
});

const removeTransaction = asyncHandler(async (req, res) => {
  const result = await deleteTransaction(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getTransactions,
  getTransaction,
  postTransaction,
  putTransaction,
  removeTransaction,
};
