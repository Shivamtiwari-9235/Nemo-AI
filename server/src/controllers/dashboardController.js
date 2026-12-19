const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  validateMonthYearParam,
  validateTrendsQuery,
  validateDashboardGoalsQuery,
} = require('../validators/phase4Validators');
const {
  getDashboard,
  getDashboardSummary,
  getDashboardBudgets,
  getDashboardGoals,
  getDashboardCommitments,
  getDashboardTrends,
} = require('../services/dashboardService');

const fetchDashboard = asyncHandler(async (req, res) => {
  const monthYear = validateMonthYearParam(req.query.month_year);
  const data = await getDashboard(req.supabase, req.user.id, monthYear);
  return sendSuccess(res, data);
});

const fetchDashboardSummary = asyncHandler(async (req, res) => {
  const monthYear = validateMonthYearParam(req.query.month_year);
  const data = await getDashboardSummary(req.supabase, req.user.id, monthYear);
  return sendSuccess(res, data);
});

const fetchDashboardBudgets = asyncHandler(async (req, res) => {
  const monthYear = validateMonthYearParam(req.query.month_year);
  const data = await getDashboardBudgets(req.supabase, req.user.id, monthYear);
  return sendSuccess(res, data);
});

const fetchDashboardGoals = asyncHandler(async (req, res) => {
  const filters = validateDashboardGoalsQuery(req.query);
  const data = await getDashboardGoals(req.supabase, req.user.id, filters);
  return sendSuccess(res, data);
});

const fetchDashboardCommitments = asyncHandler(async (req, res) => {
  const monthYear = validateMonthYearParam(req.query.month_year);
  const data = await getDashboardCommitments(req.supabase, req.user.id, monthYear);
  return sendSuccess(res, data);
});

const fetchDashboardTrends = asyncHandler(async (req, res) => {
  const { endMonthYear, months } = validateTrendsQuery(req.query);
  const data = await getDashboardTrends(req.supabase, req.user.id, endMonthYear, months);
  return sendSuccess(res, data);
});

module.exports = {
  fetchDashboard,
  fetchDashboardSummary,
  fetchDashboardBudgets,
  fetchDashboardGoals,
  fetchDashboardCommitments,
  fetchDashboardTrends,
};
