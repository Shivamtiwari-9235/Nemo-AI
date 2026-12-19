const { createClient } = require('@supabase/supabase-js');
const { getEnvConfig, validateRequiredEnv } = require('./env');
const AppError = require('../utils/AppError');

const CLIENT_AUTH_OPTIONS = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

let cachedAnonClient = null;
let cachedAdminClient = null;

/**
 * Anon client used only for JWT verification (auth.getUser(token))
 * and unauthenticated public reachability checks.
 */
function getSupabaseAnonClient() {
  if (cachedAnonClient) return cachedAnonClient;

  const config = validateRequiredEnv(getEnvConfig());
  cachedAnonClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: CLIENT_AUTH_OPTIONS,
  });
  return cachedAnonClient;
}

/**
 * Creates a fresh per-request user-scoped Supabase client.
 * PostgreSQL Row Level Security (RLS) is strictly enforced using the user's JWT.
 */
function createUserSupabaseClient(accessToken) {
  const token = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!token) {
    throw new AppError('Access token is required to create user Supabase client', 401, 'MISSING_TOKEN');
  }

  const config = validateRequiredEnv(getEnvConfig());
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: CLIENT_AUTH_OPTIONS,
  });
}

/**
 * Dedicated server-only admin client using SUPABASE_SERVICE_ROLE_KEY.
 * IMPORTANT: Never attach a user Authorization header to this client.
 * Reserve strictly for authorized server-only actions after verifying req.user.id:
 *   - bank_statements lifecycle writes & confirm_bank_statement() RPC
 *   - inserting role='assistant' messages in public.messages
 */
function getSupabaseAdminClient() {
  if (cachedAdminClient) return cachedAdminClient;

  const config = validateRequiredEnv(getEnvConfig());
  if (!config.supabaseServiceRoleKey) {
    throw new AppError(
      'Server admin client is not configured (missing SUPABASE_SERVICE_ROLE_KEY)',
      500,
      'ADMIN_CLIENT_UNCONFIGURED'
    );
  }

  cachedAdminClient = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: CLIENT_AUTH_OPTIONS,
  });
  return cachedAdminClient;
}

function resetSupabaseClientsForTests() {
  cachedAnonClient = null;
  cachedAdminClient = null;
}

module.exports = {
  getSupabaseAnonClient,
  createUserSupabaseClient,
  getSupabaseAdminClient,
  resetSupabaseClientsForTests,
};
