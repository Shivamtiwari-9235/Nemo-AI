const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  listStatements,
  getStatement,
  uploadStatement,
  reviewStatementRows,
  confirmStatement,
  discardStatement,
} = require('../services/statementService');

const getStatements = asyncHandler(async (req, res) => {
  const result = await listStatements(req.user.id, { status: req.query.status });
  return sendSuccess(res, result);
});

const getStatementById = asyncHandler(async (req, res) => {
  const result = await getStatement(req.user.id, req.params.id);
  return sendSuccess(res, result);
});

const postStatement = asyncHandler(async (req, res) => {
  const result = await uploadStatement(req.user.id, req.file);
  return sendSuccess(res, result, 201);
});

const patchStatementReview = asyncHandler(async (req, res) => {
  const result = await reviewStatementRows(req.user.id, req.params.id, req.body);
  return sendSuccess(res, result);
});

const postStatementConfirmation = asyncHandler(async (req, res) => {
  let reviewedRows;
  if (Array.isArray(req.body)) {
    reviewedRows = req.body;
  } else if (req.body && typeof req.body === 'object') {
    if (Object.prototype.hasOwnProperty.call(req.body, 'reviewed_rows')) {
      reviewedRows = req.body.reviewed_rows;
    } else if (Object.prototype.hasOwnProperty.call(req.body, 'p_reviewed_rows')) {
      reviewedRows = req.body.p_reviewed_rows;
    }
  }
  const result = await confirmStatement(req.user.id, req.params.id, { reviewedRows });
  return sendSuccess(res, result);
});

const deleteStatement = asyncHandler(async (req, res) => {
  const result = await discardStatement(req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getStatements,
  getStatementById,
  postStatement,
  patchStatementReview,
  postStatementConfirmation,
  deleteStatement,
};
