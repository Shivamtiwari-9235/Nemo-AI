import { apiRequest } from './client';

export function listExpenseEstimates() {
  return apiRequest('/expenses/estimates');
}

export function createExpenseEstimate(payload) {
  return apiRequest('/expenses/estimates', { method: 'POST', body: payload });
}

export function updateExpenseEstimate(id, payload) {
  return apiRequest(`/expenses/estimates/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}
