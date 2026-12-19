const { getEnvConfig } = require('../config/env');
const AppError = require('../utils/AppError');
const { sendError } = require('../utils/response');

function normalizeStatusCode(rawStatus) {
  const code = Number.parseInt(rawStatus, 10);
  if (Number.isInteger(code) && code >= 400 && code <= 599) {
    return code;
  }
  return 500;
}

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

function errorHandler(err, req, res, next) {
  // Express 5 best practice: delegate to default handler if headers were already sent
  if (res.headersSent) {
    return next(err);
  }

  const { isProduction } = getEnvConfig();

  // Handle malformed JSON bodies from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Malformed JSON request body', 'INVALID_JSON');
  }

  const isOperational = Boolean(err && err.isOperational);
  const statusCode = normalizeStatusCode(isOperational ? err.statusCode : err && err.status);
  const code = isOperational ? err.code : 'INTERNAL_ERROR';
  const message = isOperational
    ? err.message
    : isProduction
      ? 'Internal server error'
      : (err && err.message) || 'Internal server error';

  // Log 5xx errors without dumping tokens or environment secrets
  if (statusCode >= 500) {
    console.error(`[${new Date().toISOString()}] ${code} (${statusCode}) on ${req.method} ${req.originalUrl}`);
    if (!isProduction && err && err.message) {
      console.error(err.message);
    }
  }

  const details = isOperational ? err.details : undefined;
  return sendError(res, statusCode, message, code, details);
}

module.exports = {
  notFoundHandler,
  errorHandler,
  normalizeStatusCode,
};
