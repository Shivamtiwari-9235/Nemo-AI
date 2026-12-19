import { apiRequest, buildQuery } from './client';

export function listBudgets(filters = {}) {
  return apiRequest(`/budgets${buildQuery(filters)}`);
}

export function createBudget(payload) {
  return apiRequest('/budgets', { method: 'POST', body: payload });
}

export function updateBudget(id, payload) {
  return apiRequest(`/budgets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteBudget(id) {
  return apiRequest(`/budgets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
