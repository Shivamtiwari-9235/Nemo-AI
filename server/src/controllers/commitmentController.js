const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const { validateCommitmentCreate, validateCommitmentUpdate } = require('../validators/phase2Validators');
const {
  listCommitments,
  createCommitment,
  updateCommitment,
  deleteCommitment,
} = require('../services/commitmentService');

const getCommitments = asyncHandler(async (req, res) => {
  const items = await listCommitments(req.supabase, req.user.id);
  return sendSuccess(res, items);
});

const postCommitment = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateCommitmentCreate(cleanBody);
  const item = await createCommitment(req.supabase, req.user.id, payload);
  return sendSuccess(res, item, 201);
});

const patchCommitment = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateCommitmentUpdate(cleanBody);
  const item = await updateCommitment(req.supabase, req.user.id, req.params.id, updates);
  return sendSuccess(res, item);
});

const removeCommitment = asyncHandler(async (req, res) => {
  const result = await deleteCommitment(req.supabase, req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getCommitments,
  postCommitment,
  patchCommitment,
  removeCommitment,
};
