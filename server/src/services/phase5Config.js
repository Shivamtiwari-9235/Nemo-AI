const AppError = require('../utils/AppError');
const { getEnvConfig } = require('../config/env');

function assertPhase5Configured(config = getEnvConfig()) {
  const missing = [];
  if (!config.supabaseServiceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!config.geminiApiKey) missing.push('GEMINI_API_KEY');

  if (missing.length > 0) {
    throw new AppError(
      'Chat and statement services are not configured',
      503,
      'FEATURE_NOT_CONFIGURED',
      { missing }
    );
  }

  return config;
}

module.exports = { assertPhase5Configured };
