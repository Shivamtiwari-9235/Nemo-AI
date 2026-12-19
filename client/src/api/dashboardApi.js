import { apiRequest, buildQuery } from './client';

export function getDashboard(monthYear) {
  return apiRequest(`/dashboard${buildQuery({ month_year: monthYear })}`);
}

export function getDashboardSummary(monthYear) {
  return apiRequest(`/dashboard/summary${buildQuery({ month_year: monthYear })}`);
}

export function getDashboardBudgets(filters = {}) {
  return apiRequest(`/dashboard/budgets${buildQuery(filters)}`);
}

export function getDashboardGoals(filters = {}) {
  return apiRequest(`/dashboard/goals${buildQuery(filters)}`);
}

export function getDashboardCommitments(monthYear) {
  return apiRequest(`/dashboard/commitments${buildQuery({ month_year: monthYear })}`);
}

export function getDashboardTrends(filters = {}) {
  return apiRequest(`/dashboard/trends${buildQuery(filters)}`);
}
