function sendSuccess(res, data = null, statusCode = 200, meta = undefined) {
  const payload = { ok: true, data };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

function sendError(res, statusCode = 500, message = 'Internal server error', code = 'INTERNAL_ERROR', details = undefined) {
  const errorBody = { code, message };
  if (details !== undefined) {
    errorBody.details = details;
  }
  return res.status(statusCode).json({
    ok: false,
    error: errorBody,
  });
}

module.exports = {
  sendSuccess,
  sendError,
};
