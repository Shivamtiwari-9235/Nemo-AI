const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { stripUntrustedUserFields } = require('../validators/requestValidators');
const { validateFinancialSnapshotPayload } = require('../validators/phase2Validators');
const {
  getFinancialSnapshot,
  createFinancialSnapshot,
  updateFinancialSnapshot,
} = require('../services/financialSnapshotService');

const getSnapshot = asyncHandler(async (req, res) => {
  const snapshot = await getFinancialSnapshot(req.supabase, req.user.id);
  return sendSuccess(res, snapshot);
});

const postSnapshot = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const payload = validateFinancialSnapshotPayload(cleanBody, { requireAtLeastOne: false });
  const snapshot = await createFinancialSnapshot(req.supabase, req.user.id, payload);
  return sendSuccess(res, snapshot, 201);
});

const patchSnapshot = asyncHandler(async (req, res) => {
  const cleanBody = stripUntrustedUserFields(req.body);
  const updates = validateFinancialSnapshotPayload(cleanBody, { requireAtLeastOne: true });
  const snapshot = await updateFinancialSnapshot(req.supabase, req.user.id, updates);
  return sendSuccess(res, snapshot);
});

module.exports = {
  getSnapshot,
  postSnapshot,
  patchSnapshot,
};
