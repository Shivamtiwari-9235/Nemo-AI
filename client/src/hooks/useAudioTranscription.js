import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { transcribeAudio } from '../api/voiceApi';

function getRecordingErrorMessage(error) {
  const message = error && typeof error.message === 'string' ? error.message : '';
  if (/native module|ExpoAudio|not available/i.test(message)) {
    return 'Audio recording is unavailable in this runtime. Update Expo Go or use a development build.';
  }
  return message || 'Unable to record or transcribe audio. Please try again.';
}

function getUploadFile(uri) {
  const formData = new FormData();
  if (Platform.OS === 'web') {
    return fetch(uri)
      .then((response) => response.blob())
      .then((blob) => {
        formData.append('file', blob, 'voice.webm');
        return formData;
      });
  }

  formData.append('file', {
    uri,
    name: 'voice.m4a',
    type: 'audio/mp4',
  });
  return Promise.resolve(formData);
}

export default function useAudioTranscription(onTranscript) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [status, setStatus] = useState('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const onTranscriptRef = useRef(onTranscript);
  const operationRef = useRef(false);

  onTranscriptRef.current = onTranscript;

  const clear = useCallback(() => {
    setTranscript('');
    setError('');
    setStatus('idle');
  }, []);

  const start = useCallback(async () => {
    if (operationRef.current || recorder.isRecording) return false;
    operationRef.current = true;
    setTranscript('');
    setError('');
    setStatus('processing');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission || !permission.granted) {
        setStatus('permission-needed');
        setError('Microphone permission is needed to use voice input.');
        return false;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setStatus('listening');
      return true;
    } catch (startError) {
      setStatus(/native module|ExpoAudio/i.test(startError && startError.message) ? 'unavailable' : 'error');
      setError(getRecordingErrorMessage(startError));
      try {
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      } catch (audioModeError) {
        setError(getRecordingErrorMessage(audioModeError));
      }
      return false;
    } finally {
      operationRef.current = false;
    }
  }, [recorder]);

  const stop = useCallback(async () => {
    if (operationRef.current || !recorder.isRecording) return;
    operationRef.current = true;
    setStatus('processing');
    setError('');
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        throw new Error('No audio recording was created. Please try again.');
      }

      const formData = await getUploadFile(uri);
      const result = await transcribeAudio(formData);
      const text = result && typeof result.text === 'string' ? result.text.trim() : '';
      if (!text) {
        throw new Error('No speech was detected. Please try again.');
      }
      setTranscript(text);
      if (onTranscriptRef.current) onTranscriptRef.current(text);
      setStatus('idle');
    } catch (stopError) {
      setStatus('error');
      setError(getRecordingErrorMessage(stopError));
    } finally {
      operationRef.current = false;
      try {
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      } catch (audioModeError) {
        setError(getRecordingErrorMessage(audioModeError));
        setStatus('error');
      }
    }
  }, [recorder]);

  const abort = useCallback(() => {
    if (recorder.isRecording) {
      recorder.stop().then(
        () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }),
        (stopError) => setError(getRecordingErrorMessage(stopError))
      ).catch((audioModeError) => setError(getRecordingErrorMessage(audioModeError)));
    }
    operationRef.current = false;
    setStatus('idle');
  }, [recorder]);

  return {
    status,
    transcript,
    error,
    isListening: status === 'listening',
    clear,
    start,
    stop,
    abort,
  };
}
