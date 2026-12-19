const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendError } = require('../utils/response');
const { getServiceHealth, checkDatabaseConnectivity } = require('../services/healthService');

const getHealth = asyncHandler(async (req, res) => {
  const health = getServiceHealth();
  return sendSuccess(res, health, 200);
});

const getDbHealth = asyncHandler(async (req, res) => {
  const dbStatus = await checkDatabaseConnectivity();
  if (!dbStatus.connected) {
    return sendError(
      res,
      503,
      dbStatus.message || 'Database connectivity check failed',
      'DB_UNAVAILABLE',
      dbStatus
    );
  }
  return sendSuccess(res, dbStatus, 200);
});

module.exports = {
  getHealth,
  getDbHealth,
};
