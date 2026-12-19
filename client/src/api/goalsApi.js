import { apiRequest, buildQuery } from './client';

export function listGoals(filters = {}) {
  return apiRequest(`/goals${buildQuery(filters)}`);
}

export function createGoal(payload) {
  return apiRequest('/goals', { method: 'POST', body: payload });
}

export function updateGoal(id, payload) {
  return apiRequest(`/goals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteGoal(id) {
  return apiRequest(`/goals/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
