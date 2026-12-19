import { apiUploadRequest } from './client';

export function transcribeAudio(formData) {
  return apiUploadRequest('/voice/transcribe', formData, {
    timeoutMessage: 'Voice transcription timed out. Please check your connection and try again.',
  });
}
