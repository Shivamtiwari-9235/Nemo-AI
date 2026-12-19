const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../src/app');
const {
  GROQ_TRANSCRIPTION_MODEL,
  GROQ_TRANSCRIPTION_URL,
  MAX_AUDIO_SIZE,
  isSupportedAudioFile,
  transcribeAudio,
} = require('../src/services/voiceService');

function createAudioFile(overrides = {}) {
  const buffer = Buffer.from('sample audio');
  return {
    originalname: 'voice.m4a',
    mimetype: 'audio/mp4',
    size: buffer.length,
    buffer,
    ...overrides,
  };
}

test('transcribes uploaded audio with Groq Whisper and returns trimmed text', async () => {
  let requestUrl;
  let requestOptions;
  const result = await transcribeAudio(createAudioFile(), {
    config: { groqApiKey: 'test-groq-key' },
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return { ok: true, status: 200, json: async () => ({ text: '  Hello Nemo.  ' }) };
    },
  });

  assert.deepEqual(result, { text: 'Hello Nemo.' });
  assert.equal(requestUrl, GROQ_TRANSCRIPTION_URL);
  assert.equal(requestOptions.method, 'POST');
  assert.equal(requestOptions.headers.Authorization, 'Bearer test-groq-key');
  assert.equal(requestOptions.body.get('model'), GROQ_TRANSCRIPTION_MODEL);
  assert.equal(requestOptions.body.get('file').name, 'voice.m4a');
});

test('returns a clear configuration error when GROQ_API_KEY is missing', async () => {
  await assert.rejects(
    transcribeAudio(createAudioFile(), {
      config: { groqApiKey: '' },
      fetchImpl: async () => assert.fail('Groq must not be called without a key'),
    }),
    (error) => error.statusCode === 503 && error.code === 'VOICE_TRANSCRIPTION_NOT_CONFIGURED'
  );
});

test('rejects empty or unsupported audio before calling Groq', async () => {
  const fetchImpl = async () => assert.fail('Invalid audio must not be sent to Groq');
  const config = { groqApiKey: 'test-groq-key' };

  await assert.rejects(
    transcribeAudio(createAudioFile({ buffer: Buffer.alloc(0), size: 0 }), { config, fetchImpl }),
    (error) => error.statusCode === 400 && error.code === 'EMPTY_AUDIO'
  );
  await assert.rejects(
    transcribeAudio(createAudioFile({ originalname: 'voice.txt', mimetype: 'text/plain' }), { config, fetchImpl }),
    (error) => error.statusCode === 415 && error.code === 'AUDIO_TYPE_UNSUPPORTED'
  );
  assert.equal(
    isSupportedAudioFile(createAudioFile({
      originalname: 'voice.webm',
      mimetype: 'audio/webm;codecs=opus',
    })),
    true
  );
});

test('rejects audio larger than the upload limit', async () => {
  const largeBuffer = Buffer.alloc(MAX_AUDIO_SIZE + 1);
  await assert.rejects(
    transcribeAudio(createAudioFile({ buffer: largeBuffer, size: largeBuffer.length }), {
      config: { groqApiKey: 'test-groq-key' },
      fetchImpl: async () => assert.fail('Oversized audio must not be sent to Groq'),
    }),
    (error) => error.statusCode === 413 && error.code === 'AUDIO_TOO_LARGE'
  );
});

test('maps Groq rate limits to a clean 429 error', async () => {
  await assert.rejects(
    transcribeAudio(createAudioFile(), {
      config: { groqApiKey: 'test-groq-key' },
      fetchImpl: async () => ({ ok: false, status: 429 }),
    }),
    (error) => error.statusCode === 429 && error.code === 'TRANSCRIPTION_RATE_LIMITED'
  );
});

test('mounts the authenticated transcription route under /api/voice', async () => {
  const server = createApp().listen(0);
  await once(server, 'listening');

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/voice/transcribe`, {
      method: 'POST',
    });
    const payload = await response.json();

    assert.equal(response.status, 401);
    assert.equal(payload.error.code, 'AUTH_REQUIRED');
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
