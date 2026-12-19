const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { validateRequiredEnv } = require('../src/config/env');
const { createAuthMiddleware, requireAuth } = require('../src/middleware/authMiddleware');
const { normalizeStatusCode } = require('../src/middleware/errorHandler');
const { checkDatabaseConnectivity } = require('../src/services/healthService');
const statementRoutes = require('../src/routes/statementRoutes');
const {
  extractBearerToken,
  isValidUuid,
  stripUntrustedUserFields,
} = require('../src/validators/requestValidators');

test('validateRequiredEnv rejects missing, placeholder, and invalid URL Supabase vars', () => {
  assert.throws(
    () =>
      validateRequiredEnv({
        supabaseUrl: '',
        supabaseAnonKey: '',
      }),
    (err) => err.code === 'MISSING_ENV' && err.missingKeys.includes('SUPABASE_URL')
  );

  assert.throws(
    () =>
      validateRequiredEnv({
        supabaseUrl: 'your_supabase_project_url',
        supabaseAnonKey: 'your_supabase_anon_key',
      }),
    (err) => err.code === 'MISSING_ENV' && err.missingKeys.length === 2
  );

  assert.throws(
    () =>
      validateRequiredEnv({
        supabaseUrl: 'not-a-valid-url',
        supabaseAnonKey: 'anon-key-value',
      }),
    (err) => err.code === 'MISSING_ENV' && err.invalidKeys.length === 1
  );
});

test('requestValidators extract Bearer token and strip untrusted identity fields', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('Basic abc'), null);
  assert.equal(extractBearerToken(''), null);

  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidUuid('not-a-uuid'), false);

  const sanitized = stripUntrustedUserFields({
    amount: 500,
    user_id: 'forged-id',
    userId: 'forged-id-2',
    role: 'assistant',
  });
  assert.deepEqual(sanitized, { amount: 500 });
});

test('normalizeStatusCode returns valid 4xx/5xx codes or falls back to 500', () => {
  assert.equal(normalizeStatusCode(401), 401);
  assert.equal(normalizeStatusCode(503), 503);
  assert.equal(normalizeStatusCode(200), 500);
  assert.equal(normalizeStatusCode('bad'), 500);
  assert.equal(normalizeStatusCode(undefined), 500);
});

test('checkDatabaseConnectivity rejects PGRST301 and open anon access, accepts 42501', async () => {
  const validEnv = {
    supabaseUrl: 'https://example.supabase.co',
    supabaseAnonKey: 'valid-anon-key-shape',
  };

  const rlsDenied = await checkDatabaseConnectivity({
    envConfig: validEnv,
    getAnonClient: () => ({
      from: () => ({
        select: () => ({
          limit: async () => ({ error: { code: '42501' } }),
        }),
      }),
    }),
  });
  assert.equal(rlsDenied.connected, true);
  assert.equal(rlsDenied.serviceReachable, true);
  assert.equal(rlsDenied.rlsEnforced, true);
  assert.equal(rlsDenied.authenticatedAccessVerified, false);

  const badJwt = await checkDatabaseConnectivity({
    envConfig: validEnv,
    getAnonClient: () => ({
      from: () => ({
        select: () => ({
          limit: async () => ({ error: { code: 'PGRST301' } }),
        }),
      }),
    }),
  });
  assert.equal(badJwt.connected, false);
  assert.equal(badJwt.status, 'unhealthy');
  assert.equal(badJwt.errorCode, 'PGRST301');

  const openAnon = await checkDatabaseConnectivity({
    envConfig: validEnv,
    getAnonClient: () => ({
      from: () => ({
        select: () => ({
          limit: async () => ({ error: null }),
        }),
      }),
    }),
  });
  assert.equal(openAnon.connected, false);
  assert.equal(openAnon.rlsEnforced, false);
  assert.equal(openAnon.status, 'security_misconfiguration');
});

test('authMiddleware rejects missing and invalid tokens, accepts valid token', async () => {
  const middleware = createAuthMiddleware({
    getAnonClient: () => ({
      auth: {
        getUser: async (token) => {
          if (token === 'valid-jwt') {
            return { data: { user: { id: 'user-123', email: 'test@example.com' } }, error: null };
          }
          return { data: { user: null }, error: { message: 'Invalid token' } };
        },
      },
    }),
    createUserClient: (token) => ({ scopedToken: token }),
  });

  const run = (headers) =>
    new Promise((resolve) => {
      const req = { headers };
      middleware(req, {}, (err) => resolve({ err, req }));
    });

  const missing = await run({});
  assert.equal(missing.err.statusCode, 401);
  assert.equal(missing.err.code, 'AUTH_REQUIRED');

  const invalid = await run({ authorization: 'Bearer bad-jwt' });
  assert.equal(invalid.err.statusCode, 401);
  assert.equal(invalid.err.code, 'INVALID_TOKEN');

  const valid = await run({ authorization: 'Bearer valid-jwt' });
  assert.equal(valid.err, undefined);
  assert.equal(valid.req.user.id, 'user-123');
  assert.equal(valid.req.supabase.scopedToken, 'valid-jwt');
});

test('expired tokens fail before statement upload middleware runs', async () => {
  let uploadMiddlewareReached = false;
  const middleware = createAuthMiddleware({
    getAnonClient: () => ({
      auth: {
        getUser: async (token) => {
          assert.equal(token, 'expired-test-token');
          return { data: { user: null }, error: { message: 'token expired' } };
        },
      },
    }),
    createUserClient: () => {
      throw new Error('User client must not be created for an expired token');
    },
  });

  const error = await new Promise((resolve) => {
    middleware(
      { headers: { authorization: 'Bearer expired-test-token' } },
      {},
      (authError) => {
        if (!authError) uploadMiddlewareReached = true;
        resolve(authError);
      }
    );
  });

  const postStatementRoute = statementRoutes.stack.find(
    (layer) => layer.route && layer.route.path === '/' && layer.route.methods.post
  );
  assert.equal(error.statusCode, 401);
  assert.equal(error.code, 'INVALID_TOKEN');
  assert.equal(uploadMiddlewareReached, false);
  assert.equal(statementRoutes.stack[0].handle, requireAuth);
  assert.equal(postStatementRoute.route.stack[0].name, 'receiveSinglePdf');
});

test('GET /api/health returns 200 and unknown routes return 404 JSON', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    const healthJson = await healthRes.json();
    assert.equal(healthRes.status, 200);
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.data.service, 'nemo-finance-server');

    const notFoundRes = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`);
    const notFoundJson = await notFoundRes.json();
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundJson.ok, false);
    assert.equal(notFoundJson.error.code, 'NOT_FOUND');
  } finally {
    server.close();
  }
});
