import { apiRequest } from './client';

export function getOnboardingProgress() {
  return apiRequest('/onboarding/progress');
}

export function updateOnboardingProgress(payload) {
  return apiRequest('/onboarding/progress', { method: 'PATCH', body: payload });
}
