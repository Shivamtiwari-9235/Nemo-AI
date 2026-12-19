const { Blob } = require('node:buffer');
const AppError = require('../utils/AppError');
const { getEnvConfig } = require('../config/env');

const GROQ_TRANSCRIPTION_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_TRANSCRIPTION_MODEL = 'whisper-large-v3-turbo';
const MAX_AUDIO_SIZE = 25 * 1024 * 1024;
const SUPPORTED_EXTENSIONS = new Set(['.m4a', '.mp3', '.wav', '.webm']);
const SUPPORTED_MIME_TYPES = new Set([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'application/octet-stream',
]);

function getAudioExtension(fileName) {
  const safeName = String(fileName || '').split(/[\\/]/).pop() || '';
  const lastDot = safeName.lastIndexOf('.');
  return lastDot >= 0 ? safeName.slice(lastDot).toLowerCase() : '';
}

function isSupportedAudioFile(file) {
  const mimeType = String(file && file.mimetype || '').toLowerCase().split(';')[0].trim();
  return Boolean(
    file &&
    SUPPORTED_EXTENSIONS.has(getAudioExtension(file.originalname)) &&
    SUPPORTED_MIME_TYPES.has(mimeType)
  );
}

function validateAudioFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new AppError('An audio file is required', 400, 'AUDIO_REQUIRED');
  }
  if (file.buffer.length === 0 || file.size === 0) {
    throw new AppError('The uploaded audio file is empty', 400, 'EMPTY_AUDIO');
  }
  if (file.buffer.length > MAX_AUDIO_SIZE || file.size > MAX_AUDIO_SIZE) {
    throw new AppError('Audio exceeds the 25 MB upload limit', 413, 'AUDIO_TOO_LARGE');
  }
  if (!isSupportedAudioFile(file)) {
    throw new AppError('Audio must be an m4a, mp3, wav, or webm file', 415, 'AUDIO_TYPE_UNSUPPORTED');
  }
}

async function transcribeAudio(file, {
  config = getEnvConfig(),
  fetchImpl = global.fetch,
} = {}) {
  validateAudioFile(file);
  if (!config.groqApiKey) {
    throw new AppError(
      'Voice transcription is not configured on the server',
      503,
      'VOICE_TRANSCRIPTION_NOT_CONFIGURED'
    );
  }
  if (typeof fetchImpl !== 'function') {
    throw new AppError('Voice transcription is unavailable on the server', 503, 'VOICE_TRANSCRIPTION_UNAVAILABLE');
  }

  const safeName = String(file.originalname).split(/[\\/]/).pop();
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mimetype }), safeName);
  form.append('model', GROQ_TRANSCRIPTION_MODEL);

  let response;
  const abortController = new AbortController();
  const timeoutId = setTimeout(() => abortController.abort(), 65000);
  try {
    response = await fetchImpl(GROQ_TRANSCRIPTION_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.groqApiKey}` },
      body: form,
      signal: abortController.signal,
    });
  } catch (_error) {
    if (abortController.signal.aborted) {
      throw new AppError('Voice transcription timed out. Please try again.', 504, 'TRANSCRIPTION_TIMEOUT');
    }
    throw new AppError('Unable to reach the transcription service', 502, 'TRANSCRIPTION_PROVIDER_ERROR');
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 429) {
    throw new AppError(
      'Voice transcription is temporarily rate limited. Please try again shortly.',
      429,
      'TRANSCRIPTION_RATE_LIMITED'
    );
  }
  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      'Voice transcription is not configured correctly on the server',
      503,
      'VOICE_TRANSCRIPTION_NOT_CONFIGURED'
    );
  }
  if (!response.ok) {
    throw new AppError('The transcription service could not process this audio', 502, 'TRANSCRIPTION_PROVIDER_ERROR');
  }

  let result;
  try {
    result = await response.json();
  } catch (_error) {
    throw new AppError('The transcription service returned an invalid response', 502, 'TRANSCRIPTION_INVALID_RESPONSE');
  }

  if (!result || typeof result.text !== 'string' || !result.text.trim()) {
    throw new AppError('No speech was detected in the audio', 422, 'TRANSCRIPTION_EMPTY');
  }

  return { text: result.text.trim() };
}

module.exports = {
  GROQ_TRANSCRIPTION_URL,
  GROQ_TRANSCRIPTION_MODEL,
  MAX_AUDIO_SIZE,
  isSupportedAudioFile,
  transcribeAudio,
};
