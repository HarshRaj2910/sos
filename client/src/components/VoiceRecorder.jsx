import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload, Trash2 } from 'lucide-react';
import { sosApi } from '../api/sosApi.js';
import { extractErrorMessage } from '../api/client.js';

const MAX_SECONDS = 30;

export function VoiceRecorder({ alertId, guestToken = null, onUploaded }) {
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  async function startRecording() {
    setError('');
    setStatusMsg('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const chosenType =
        typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
          : undefined;

      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || chosenType || 'audio/webm',
        });
        if (blob.size === 0) {
          setError('No audio was captured. Please check your microphone and try again.');
          setRecording(false);
          return;
        }
        setAudioBlob(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        setRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setSeconds(0);

      timerRef.current = setInterval(() => {
        setSeconds((prev) => {
          if (prev + 1 >= MAX_SECONDS) {
            stopRecording();
            return MAX_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      setError(`Could not access microphone: ${err.message}`);
    }
  }

  function clearClip() {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setAudioBlob(null);
    setSeconds(0);
    setStatusMsg('');
  }

  async function handleUpload() {
    if (!audioBlob) return;
    setUploading(true);
    setError('');
    setStatusMsg('');

    try {
      const data = await sosApi.uploadVoiceNote(alertId, audioBlob, guestToken);
      setStatusMsg('Voice note uploaded and shared with responders.');
      clearClip();
      if (onUploaded) onUploaded(data.alert);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to upload voice note.'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bg-surface border border-navy/10 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-navy">
          Voice note (optional, max {MAX_SECONDS}s)
        </span>
        {recording && (
          <span className="text-xs font-bold text-emergency">
            Recording {seconds}s
          </span>
        )}
      </div>

      {!audioBlob ? (
        <div className="flex gap-2">
          {!recording ? (
            <button
              type="button"
              onClick={startRecording}
              className="min-h-[48px] inline-flex items-center gap-2 text-sm font-bold bg-navy hover:bg-navy/90 text-white px-5 rounded-xl"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              Record Voice Note
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="min-h-[48px] inline-flex items-center gap-2 text-sm font-bold bg-emergency hover:bg-emergency/90 text-white px-5 rounded-xl"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              Stop ({MAX_SECONDS - seconds}s left)
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <audio controls src={previewUrl} className="w-full h-11" />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={handleUpload}
              className="min-h-[48px] inline-flex items-center gap-1.5 text-sm font-bold bg-safe hover:bg-safe/90 text-white px-5 rounded-xl disabled:opacity-60"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              {uploading ? 'Uploading...' : 'Send Voice Note'}
            </button>
            <button
              type="button"
              onClick={clearClip}
              className="min-h-[48px] inline-flex items-center gap-1.5 text-sm font-semibold border border-navy/20 bg-white hover:bg-surface text-navy px-4 rounded-xl"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Discard
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <p className="text-sm text-safe font-medium" role="status">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="text-sm text-emergency font-medium" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
