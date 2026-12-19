import { apiRequest } from './client';

export function listIncome() {
  return apiRequest('/income');
}

export function createIncome(payload) {
  return apiRequest('/income', { method: 'POST', body: payload });
}

export function updateIncome(id, payload) {
  return apiRequest(`/income/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
}
