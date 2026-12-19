import { apiRequest, apiUploadRequest, buildQuery } from './client';

export function listStatements(filters = {}) {
  return apiRequest(`/statements${buildQuery(filters)}`);
}

export function uploadStatementPdf(formData) {
  return apiUploadRequest('/statements', formData);
}

export function getStatementPreview(id) {
  return apiRequest(`/statements/${encodeURIComponent(id)}`);
}

export function reviewStatementRows(id, rows) {
  return apiRequest(`/statements/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    body: rows,
  });
}

export function confirmStatement(id) {
  return apiRequest(`/statements/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
  });
}

export function discardStatement(id) {
  return apiRequest(`/statements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
