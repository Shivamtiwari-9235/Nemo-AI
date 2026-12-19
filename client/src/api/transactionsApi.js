import { apiRequest, buildQuery } from './client';

export function listTransactions(filters = {}) {
  return apiRequest(`/transactions${buildQuery(filters)}`);
}

export function getTransaction(id) {
  return apiRequest(`/transactions/${encodeURIComponent(id)}`);
}

export function createTransaction(payload) {
  return apiRequest('/transactions', { method: 'POST', body: payload });
}

export function updateTransaction(id, payload) {
  return apiRequest(`/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteTransaction(id) {
  return apiRequest(`/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
