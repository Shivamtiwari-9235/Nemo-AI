const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function extractBearerToken(authorizationHeader) {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') {
    return null;
  }
  const parts = authorizationHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }
  return parts[1];
}

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Removes client-supplied identity fields so controllers/services
 * always rely exclusively on req.user.id from the verified JWT.
 */
function stripUntrustedUserFields(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return payload;
  }
  const sanitized = { ...payload };
  delete sanitized.user_id;
  delete sanitized.userId;
  delete sanitized.role;
  return sanitized;
}

module.exports = {
  extractBearerToken,
  isValidUuid,
  isNonEmptyString,
  stripUntrustedUserFields,
};
