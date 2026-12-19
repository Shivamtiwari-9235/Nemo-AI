const AppError = require('../utils/AppError');
const { isValidUuid, stripUntrustedUserFields } = require('../validators/requestValidators');

/**
 * Ensures specified route params are valid UUIDs.
 */
function validateUuidParams(...paramNames) {
  return function uuidParamMiddleware(req, res, next) {
    for (const name of paramNames) {
      const value = req.params?.[name];
      if (!isValidUuid(value)) {
        return next(new AppError(`Invalid UUID parameter: ${name}`, 400, 'INVALID_PARAM'));
      }
    }
    return next();
  };
}

/**
 * Ensures req.body is a non-null plain object and strips untrusted identity fields.
 */
function validateJsonBody(requiredFields = []) {
  return function jsonBodyMiddleware(req, res, next) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return next(new AppError('Request body must be a valid JSON object', 400, 'INVALID_BODY'));
    }

    req.body = stripUntrustedUserFields(req.body);

    const missing = requiredFields.filter(
      (field) => req.body[field] === undefined || req.body[field] === null
    );
    if (missing.length > 0) {
      return next(
        new AppError(
          `Missing required fields: ${missing.join(', ')}`,
          400,
          'VALIDATION_ERROR',
          { missing }
        )
      );
    }

    return next();
  };
}

module.exports = {
  validateUuidParams,
  validateJsonBody,
};
