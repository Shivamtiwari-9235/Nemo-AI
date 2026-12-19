const dotenv = require('dotenv');

dotenv.config();

const REQUIRED_ENV_VARS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];

const PLACEHOLDER_PATTERNS = [
  /^your_/i,
  /^<.*>$/,
  /^replace_/i,
  /placeholder/i,
];

function isPlaceholderValue(value) {
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseCorsOrigins(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    return [];
  }
  return rawValue
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function getEnvConfig() {
  const rawPort = (process.env.PORT || '5000').trim();
  const parsedPort = Number.parseInt(rawPort, 10);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
    ? parsedPort
    : 5000;

  const nodeEnv = (process.env.NODE_ENV || 'development').trim() || 'development';

  return {
    port,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
    supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
    supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
    // Server-only key. Never return or log this value.
    supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || '').trim() || 'gemini-3.5-flash-lite',
    groqApiKey: (process.env.GROQ_API_KEY || '').trim(),
  };
}

function validateRequiredEnv(config = getEnvConfig()) {
  const missing = [];
  const invalid = [];

  for (const key of REQUIRED_ENV_VARS) {
    const val = key === 'SUPABASE_URL' ? config.supabaseUrl : config.supabaseAnonKey;
    if (!val || isPlaceholderValue(val)) {
      missing.push(key);
    }
  }

  if (config.supabaseUrl && !isPlaceholderValue(config.supabaseUrl) && !isValidHttpUrl(config.supabaseUrl)) {
    invalid.push('SUPABASE_URL (must be a valid http/https URL)');
  }

  if (missing.length > 0 || invalid.length > 0) {
    const parts = [];
    if (missing.length > 0) parts.push(`Missing required environment variables: ${missing.join(', ')}`);
    if (invalid.length > 0) parts.push(`Invalid environment variables: ${invalid.join(', ')}`);
    const error = new Error(parts.join('; '));
    error.code = 'MISSING_ENV';
    error.missingKeys = missing;
    error.invalidKeys = invalid;
    throw error;
  }

  return config;
}

module.exports = {
  REQUIRED_ENV_VARS,
  getEnvConfig,
  validateRequiredEnv,
  parseCorsOrigins,
  isValidHttpUrl,
};
