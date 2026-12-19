import { apiRequest } from './client';

export function listCommitments() {
  return apiRequest('/commitments');
}

export function createCommitment(payload) {
  return apiRequest('/commitments', { method: 'POST', body: payload });
}

export function updateCommitment(id, payload) {
  return apiRequest(`/commitments/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
}
