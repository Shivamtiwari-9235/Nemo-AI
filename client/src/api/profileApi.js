import { apiRequest } from './client';

export function getProfile() {
  return apiRequest('/profile');
}

export function updateProfile(payload) {
  return apiRequest('/profile', { method: 'PATCH', body: payload });
}
