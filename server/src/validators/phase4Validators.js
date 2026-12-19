const AppError = require('../utils/AppError');
const { SAVINGS_GOAL_STATUSES } = require('../config/constants');
const { getMonthDateRange } = require('./phase3Validators');

const MONTH_YEAR_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function getCurrentUtcMonthYear() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function validateMonthYearParam(rawMonthYear) {
  if (rawMonthYear === undefined || rawMonthYear === '') {
    return getCurrentUtcMonthYear();
  }
  if (typeof rawMonthYear !== 'string' || !MONTH_YEAR_REGEX.test(rawMonthYear.trim())) {
    throw new AppError('month_year must be in YYYY-MM format', 400, 'VALIDATION_ERROR', {
      field: 'month_year',
    });
  }
  return rawMonthYear.trim();
}

function validateTrendsQuery(query = {}) {
  const endMonthYear = validateMonthYearParam(query.month_year);

  let months = 6;
  if (query.months !== undefined && query.months !== '') {
    const raw = typeof query.months === 'string' ? query.months.trim() : String(query.months);
    if (!/^\d+$/.test(raw)) {
      throw new AppError('months must be an integer between 1 and 12', 400, 'VALIDATION_ERROR', {
        field: 'months',
      });
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 12) {
      throw new AppError('months must be an integer between 1 and 12', 400, 'VALIDATION_ERROR', {
        field: 'months',
      });
    }
    months = parsed;
  }

  return {
    endMonthYear,
    months,
  };
}

function validateDashboardGoalsQuery(query = {}) {
  const filters = {};
  if (query.status !== undefined && query.status !== '') {
    if (!SAVINGS_GOAL_STATUSES.includes(query.status)) {
      throw new AppError(`status must be one of: ${SAVINGS_GOAL_STATUSES.join(', ')}`, 400, 'VALIDATION_ERROR', {
        field: 'status',
      });
    }
    filters.status = query.status;
  }
  return filters;
}

function listConsecutiveMonthYears(endMonthYear, count) {
  const [endYear, endMonth] = endMonthYear.split('-').map(Number);
  const result = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(endYear, endMonth - 1 - i, 1));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    result.push(`${y}-${m}`);
  }
  return result;
}

function getTrendsDateRange(endMonthYear, months) {
  const monthYears = listConsecutiveMonthYears(endMonthYear, months);
  const { startDate } = getMonthDateRange(monthYears[0]);
  const { endDate } = getMonthDateRange(monthYears[monthYears.length - 1]);
  return { monthYears, startDate, endDate };
}

module.exports = {
  getCurrentUtcMonthYear,
  validateMonthYearParam,
  validateTrendsQuery,
  validateDashboardGoalsQuery,
  listConsecutiveMonthYears,
  getTrendsDateRange,
};
