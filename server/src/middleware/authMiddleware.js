const AppError = require('../utils/AppError');
const { getSupabaseAnonClient, createUserSupabaseClient } = require('../config/supabase');
const { extractBearerToken } = require('../validators/requestValidators');

/**
 * Factory allowing dependency injection in automated tests while defaulting
 * to the real Supabase anon & user-scoped client builders in production.
 */
function createAuthMiddleware({
  getAnonClient = getSupabaseAnonClient,
  createUserClient = createUserSupabaseClient,
} = {}) {
  return async function requireAuth(req, res, next) {
    try {
      const token = extractBearerToken(req.headers?.authorization);
      if (!token) {
        return next(
          new AppError('Missing or malformed Authorization Bearer token', 401, 'AUTH_REQUIRED')
        );
      }

      const anonClient = getAnonClient();
      const { data, error } = await anonClient.auth.getUser(token);

      if (error || !data || !data.user || !data.user.id) {
        return next(new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN'));
      }

      // Attach verified user identity and a user-scoped RLS client
      req.user = {
        id: data.user.id,
        email: data.user.email || null,
      };
      req.accessToken = token;
      req.supabase = createUserClient(token);

      return next();
    } catch (err) {
      if (err instanceof AppError) {
        return next(err);
      }
      if (err && err.code === 'MISSING_ENV') {
        return next(new AppError('Server configuration error', 500, 'SERVER_MISCONFIGURED'));
      }
      return next(new AppError('Authentication verification failed', 500, 'AUTH_ERROR'));
    }
  };
}

const requireAuth = createAuthMiddleware();

module.exports = {
  requireAuth,
  createAuthMiddleware,
};
