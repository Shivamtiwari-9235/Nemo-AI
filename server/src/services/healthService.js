const { getEnvConfig, validateRequiredEnv } = require('../config/env');
const { getSupabaseAnonClient } = require('../config/supabase');

function getServiceHealth() {
  const config = getEnvConfig();
  return {
    status: 'healthy',
    service: 'nemo-finance-server',
    environment: config.nodeEnv,
    timestamp: new Date().toISOString(),
    envConfigured: Boolean(config.supabaseUrl && config.supabaseAnonKey),
    adminConfigured: Boolean(config.supabaseServiceRoleKey),
  };
}

/**
 * Verifies PostgREST -> PostgreSQL reachability using the anon client WITHOUT
 * falsely treating invalid-JWT errors (e.g. PGRST301) as healthy connectivity.
 *
 * Expected least-privilege outcome against 001_initial_schema.sql:
 * - PostgreSQL returns code '42501' (insufficient_privilege) for anon on public.profiles,
 *   which proves PostgREST reached PostgreSQL AND anon access is blocked.
 * - Authenticated database access is verified separately via GET /api/auth/me.
 * - If no error is returned to anon on public.profiles, that indicates an unexpected
 *   privilege/RLS misconfiguration and is flagged as unhealthy.
 */
async function checkDatabaseConnectivity({
  getAnonClient = getSupabaseAnonClient,
  envConfig = getEnvConfig(),
} = {}) {
  try {
    validateRequiredEnv(envConfig);
  } catch (err) {
    return {
      connected: false,
      serviceReachable: false,
      authenticatedAccessVerified: false,
      rlsEnforced: null,
      status: 'misconfigured',
      message: err.message,
      timestamp: new Date().toISOString(),
    };
  }

  try {
    const anonClient = getAnonClient();
    const { error } = await anonClient
      .from('profiles')
      .select('id')
      .limit(1);

    // Expected least-privilege rejection from PostgreSQL (anon has no SELECT on public.profiles)
    if (error && error.code === '42501') {
      return {
        connected: true,
        serviceReachable: true,
        authenticatedAccessVerified: false,
        rlsEnforced: true,
        status: 'reachable_rls_enforced',
        message: 'Supabase PostgreSQL is reachable and anon access to profiles is blocked as expected. Verify authenticated access via GET /api/auth/me.',
        timestamp: new Date().toISOString(),
      };
    }

    // Any other error (including PGRST301 invalid JWT, network error, missing table 42P01, etc.)
    // MUST fail the connectivity check rather than report a false positive.
    if (error) {
      return {
        connected: false,
        serviceReachable: false,
        authenticatedAccessVerified: false,
        rlsEnforced: null,
        status: 'unhealthy',
        errorCode: error.code || 'DB_ERROR',
        message: 'Supabase database check failed',
        timestamp: new Date().toISOString(),
      };
    }

    // No error for unauthenticated anon SELECT on public.profiles violates least-privilege grants
    return {
      connected: false,
      serviceReachable: true,
      authenticatedAccessVerified: false,
      rlsEnforced: false,
      status: 'security_misconfiguration',
      message: 'Unexpected unauthenticated read access on public.profiles; verify grants and RLS policies.',
      timestamp: new Date().toISOString(),
    };
  } catch (_err) {
    return {
      connected: false,
      serviceReachable: false,
      authenticatedAccessVerified: false,
      rlsEnforced: null,
      status: 'unreachable',
      message: 'Unable to reach Supabase service',
      timestamp: new Date().toISOString(),
    };
  }
}

module.exports = {
  getServiceHealth,
  checkDatabaseConnectivity,
};
