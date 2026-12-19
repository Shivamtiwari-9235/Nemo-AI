const AppError = require('../utils/AppError');
const { getSupabaseAnonClient } = require('../config/supabase');

function logAuthDiagnostic(error, context) {
  if (process.env.NODE_ENV !== 'production') {
    console.error({
      context,
      name: error?.name,
      status: error?.status,
      code: error?.code,
      message: error?.message,
      causeCode: error?.cause?.code,
      causeMessage: error?.cause?.message,
    });
  }
}

function mapSupabaseAuthError(error, context) {
  logAuthDiagnostic(error, context);
  const status = error && error.status;
  const errorCode = error && error.code;
  const msg = (error && error.message ? error.message : '').toLowerCase();

  if (context === 'signup') {
    if (status === 429 || (error && error.code === 'over_email_send_rate_limit')) {
      return new AppError(
        'Too many signup attempts. Please wait a bit before trying again.',
        429,
        'RATE_LIMITED'
      );
    }
    if (msg.includes('already registered') || msg.includes('already exists')) {
      return new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }
    if (status === 400 || status === 422) {
      return new AppError('Unable to create account with the provided details', 400, 'SIGNUP_FAILED');
    }
  }

  if (context === 'login') {
    if (status === 429 || errorCode === 'over_request_rate_limit') {
      return new AppError(
        'Too many login attempts. Please wait a bit before trying again.',
        429,
        'RATE_LIMITED'
      );
    }
    if (errorCode === 'email_not_confirmed' || msg.includes('email not confirmed')) {
      return new AppError('Please confirm your email address before logging in', 403, 'EMAIL_NOT_CONFIRMED');
    }
    if (
      errorCode === 'invalid_credentials' ||
      status === 400 ||
      msg.includes('invalid login credentials')
    ) {
      return new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
  }

  return new AppError('Authentication service request failed', 500, 'AUTH_SERVICE_ERROR');
}

function sanitizeAuthSession(session) {
  if (!session) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    token_type: session.token_type || 'bearer',
    expires_in: session.expires_in,
    expires_at: session.expires_at,
  };
}

function sanitizeAuthUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || null,
    full_name: user.user_metadata?.full_name || '',
    email_confirmed_at: user.email_confirmed_at || null,
  };
}

async function signupUser({ email, password, full_name }, { getAnonClient = getSupabaseAnonClient } = {}) {
  let result;
  try {
    const anonClient = getAnonClient();
    result = await anonClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: full_name || '',
        },
      },
    });
  } catch (error) {
    logAuthDiagnostic(error, 'signup');
    throw error;
  }

  const { data, error } = result;

  if (error) {
    throw mapSupabaseAuthError(error, 'signup');
  }

  // Supabase may return a user with empty identities array for duplicate emails when email confirmation is enabled
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  return {
    user: sanitizeAuthUser(data.user),
    session: sanitizeAuthSession(data.session),
    email_confirmation_required: !data.session,
  };
}

async function loginUser({ email, password }, { getAnonClient = getSupabaseAnonClient } = {}) {
  let result;
  try {
    const anonClient = getAnonClient();
    result = await anonClient.auth.signInWithPassword({
      email,
      password,
    });
  } catch (error) {
    logAuthDiagnostic(error, 'login');
    throw error;
  }

  const { data, error } = result || {};

  if (error) {
    throw mapSupabaseAuthError(error, 'login');
  }

  if (!data || !data.user || !data.session) {
    const diagnostic = Object.assign(
      new Error('Supabase login returned an incomplete success response'),
      { status: 502, code: 'AUTH_SERVICE_INVALID_RESPONSE' }
    );
    logAuthDiagnostic(diagnostic, 'login');
    throw new AppError(
      'Authentication service returned an invalid login response',
      502,
      'AUTH_SERVICE_INVALID_RESPONSE'
    );
  }

  return {
    user: sanitizeAuthUser(data.user),
    session: sanitizeAuthSession(data.session),
  };
}

/**
 * Clears the local session on the scoped Supabase client (scope: 'local').
 * Note: This does not claim immediate server-side revocation of already-issued JWTs
 * across other devices.
 */
async function logoutUser(userSupabaseClient) {
  const { error } = await userSupabaseClient.auth.signOut({ scope: 'local' });
  if (error) {
    throw new AppError('Failed to log out session', 500, 'LOGOUT_FAILED');
  }
  return {
    logged_out: true,
    scope: 'local',
  };
}

module.exports = {
  signupUser,
  loginUser,
  logoutUser,
};
