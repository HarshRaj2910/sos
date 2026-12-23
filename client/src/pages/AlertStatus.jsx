import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  PhoneCall,
  Save,
  CheckCircle2,
  Clock,
  Navigation,
  Mic,
  Square,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { sosApi } from '../api/sosApi.js';
import { extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getGuestTokenForAlert, updateSavedGuestAlertStatus } from '../services/guestAlerts.js';
import { StatusStepper } from '../components/StatusStepper.jsx';
import { MapView } from '../components/MapView.jsx';
import { VoiceRecorder } from '../components/VoiceRecorder.jsx';
import { VoiceNotePlayer } from '../components/VoiceNotePlayer.jsx';
import { EMERGENCY_TYPES } from '../constants/emergencies.js';
import { BLOOD_GROUPS, ROLE_LABELS } from '../constants/roles.js';
import { formatDistance } from '../utils/distance.js';

const SOCKET_URL = import.meta.env.VITE_API_BASE_URL || undefined;
const AUTO_RECORD_DURATION_SEC = 12;

export function AlertStatus() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { socket: userSocket } = useSocket();
  const { showToast } = useToast();
  const guestToken = getGuestTokenForAlert(id);

  const [alert, setAlert] = useState(null);
  const [dispatches, setDispatches] = useState([]);
  const [livePositions, setLivePositions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Auto-record & live speech-to-text AI triage state
  const pendingAutoRecordRef = useRef(false);
  const countdownTimersRef = useRef([]);
  const mediaRecorderRef = useRef(null);
  const speechRecRef = useRef(null);
  const chunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const transcriptRef = useRef('');
  const cancelledRef = useRef(false);
  const speechLangRef = useRef('hi-IN');

  const [autoPhase, setAutoPhase] = useState('idle');
  const [countdownSec, setCountdownSec] = useState(2);
  const [recordSecLeft, setRecordSecLeft] = useState(AUTO_RECORD_DURATION_SEC);
  const [speechLang, setSpeechLang] = useState('hi-IN');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [autoNote, setAutoNote] = useState('');

  useEffect(() => {
    speechLangRef.current = speechLang;
  }, [speechLang]);

  const [form, setForm] = useState({
    emergencyType: 'unknown',
    peopleCount: 1,
    hasInjuries: false,
    needsBlood: false,
    bloodGroupNeeded: '',
    descriptionText: '',
    guestName: '',
    guestEmail: '',
    guestPhone: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  const loadAlert = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await sosApi.getAlert(id, guestToken);
      setAlert(data.alert);
      setDispatches(data.dispatches || []);
      updateSavedGuestAlertStatus(id, data.alert.status);
      setForm({
        emergencyType: data.alert.emergencyType || 'unknown',
        peopleCount: data.alert.peopleCount || 1,
        hasInjuries: Boolean(data.alert.hasInjuries),
        needsBlood: Boolean(data.alert.needsBlood),
        bloodGroupNeeded: data.alert.bloodGroupNeeded || '',
        descriptionText: data.alert.descriptionText || '',
        guestName:
          data.alert.guestContact?.name || data.alert.reporter?.name || '',
        guestEmail:
          data.alert.guestContact?.email || data.alert.reporter?.email || '',
        guestPhone:
          data.alert.guestContact?.phone || data.alert.reporter?.phone || '',
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load SOS alert.'));
    } finally {
      setLoading(false);
    }
  }, [id, guestToken]);

  useEffect(() => {
    loadAlert();
  }, [loadAlert]);

  const stopAutoRecordingAndSend = useCallback(() => {
    countdownTimersRef.current.forEach((tid) => clearTimeout(tid));
    countdownTimersRef.current = [];
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore already stopped
      }
      speechRecRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelAutoRecording = useCallback(() => {
    cancelledRef.current = true;
    stopAutoRecordingAndSend();
    setAutoPhase('idle');
    setAutoNote('Audio recording cancelled.');
  }, [stopAutoRecordingAndSend]);

  const startAutoRecording = useCallback(async () => {
    cancelledRef.current = false;
    transcriptRef.current = '';
    setLiveTranscript('');
    setAutoNote('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAutoPhase('error');
      setAutoNote('Microphone not supported in this browser. You can type details below.');
      return;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (micErr) {
      setAutoPhase('error');
      setAutoNote(
        `Microphone access failed (${micErr?.message || 'permission denied'}). Allow microphone in browser address bar or type details below.`
      );
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = speechLangRef.current;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i += 1) {
            combined += `${event.results[i][0].transcript} `;
          }
          const clean = combined.trim();
          transcriptRef.current = clean;
          setLiveTranscript(clean);
        };
        rec.onerror = () => {};
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // Proceed with audio clip even if SpeechRecognition fails
      }
    }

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

    let recorder;
    try {
      recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (cancelledRef.current) return;

      const finalMime = recorder.mimeType || chosenType || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: finalMime });
      const spokenText = transcriptRef.current.trim();

      setAutoPhase('sending');
      setAutoNote(
        spokenText
          ? 'Sending audio & transcript to notify matching units...'
          : 'Uploading audio clip to responders...'
      );

      try {
        if (blob.size > 0) {
          const voiceRes = await sosApi.uploadVoiceNote(id, blob, guestToken);
          if (voiceRes?.alert) setAlert(voiceRes.alert);
        }

        if (spokenText) {
          const detailRes = await sosApi.updateDetails(
            id,
            { descriptionText: spokenText },
            guestToken
          );
          if (detailRes?.alert) {
            setAlert(detailRes.alert);
            setForm((p) => ({ ...p, descriptionText: spokenText }));
          }
          if (detailRes?.dispatches) setDispatches(detailRes.dispatches);
          showToast('Voice details sent to responders.', 'success');
          setAutoNote(`Sent: "${spokenText}"`);
        } else if (blob.size > 0) {
          showToast('Voice note uploaded.', 'success');
          setAutoNote('Voice note sent. You can also type details below.');
        } else {
          setAutoPhase('error');
          setAutoNote('No audio was captured. Please check your microphone and tap Speak.');
          return;
        }
        setAutoPhase('done');
      } catch (err) {
        setAutoPhase('error');
        setAutoNote(extractErrorMessage(err, 'Could not upload audio.'));
      }
    };

    mediaRecorderRef.current = recorder;
    // Use 250ms timeslice so audio chunks arrive reliably even on short clips
    recorder.start(250);
    setAutoPhase('recording');
    setRecordSecLeft(AUTO_RECORD_DURATION_SEC);

    recordTimerRef.current = setInterval(() => {
      setRecordSecLeft((prev) => {
        if (prev <= 1) {
          stopAutoRecordingAndSend();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [id, guestToken, stopAutoRecordingAndSend, showToast]);

  const alertIdLoaded = alert?.id || null;

  useEffect(() => {
    if (loading || !alertIdLoaded) return undefined;
    if (searchParams.get('autoRecord') !== '1' && !pendingAutoRecordRef.current) {
      return undefined;
    }

    pendingAutoRecordRef.current = true;
    setAutoPhase('countdown');
    setCountdownSec(2);

    const t1 = setTimeout(() => setCountdownSec(1), 1000);
    const t2 = setTimeout(() => {
      pendingAutoRecordRef.current = false;
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('autoRecord');
      setSearchParams(nextParams, { replace: true });
      startAutoRecording();
    }, 2000);

    countdownTimersRef.current = [t1, t2];

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [loading, alertIdLoaded, searchParams, setSearchParams, startAutoRecording]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      stopAutoRecordingAndSend();
    };
  }, [stopAutoRecordingAndSend]);

  useEffect(() => {
    const bindEvents = (sock) => {
      const handleDetails = ({ alert: updated }) => {
        if (updated?.id === id) setAlert(updated);
      };

      const handleTriage = ({ alert: updated, autoRouted }) => {
        if (updated?.id === id) {
          setAlert(updated);
          setForm((prev) => ({
            ...prev,
            emergencyType: updated.emergencyType || prev.emergencyType,
          }));
          if (autoRouted) {
            loadAlert();
          }
        }
      };

      const handleStatus = ({ alert: updated, dispatch: updatedDispatch }) => {
        if (updated?.id === id) {
          setAlert(updated);
          updateSavedGuestAlertStatus(id, updated.status);
        }
        if (updatedDispatch?.id) {
          setDispatches((prev) => {
            const exists = prev.some((d) => d.id === updatedDispatch.id);
            if (!exists) return [updatedDispatch, ...prev];
            return prev.map((d) =>
              d.id === updatedDispatch.id ? { ...d, ...updatedDispatch } : d
            );
          });
        } else {
          loadAlert();
        }
      };

      const handleResponderLocation = (payload) => {
        if (payload?.alertId !== id || !payload.location) return;
        setLivePositions((prev) => ({
          ...prev,
          [payload.dispatchId]: payload,
        }));
      };

      sock.on('sos:details_updated', handleDetails);
      sock.on('sos:triage_updated', handleTriage);
      sock.on('sos:status_updated', handleStatus);
      sock.on('responder:location', handleResponderLocation);

      return () => {
        sock.off('sos:details_updated', handleDetails);
        sock.off('sos:triage_updated', handleTriage);
        sock.off('sos:status_updated', handleStatus);
        sock.off('responder:location', handleResponderLocation);
      };
    };

    if (isAuthenticated && userSocket) {
      userSocket.emit('alert:join', { alertId: id });
      return bindEvents(userSocket);
    }

    if (!isAuthenticated && guestToken) {
      const guestSocket = io(SOCKET_URL, {
        auth: { alertId: id, guestToken },
        transports: ['websocket', 'polling'],
      });
      const unbind = bindEvents(guestSocket);
      return () => {
        unbind();
        guestSocket.disconnect();
      };
    }

    return undefined;
  }, [isAuthenticated, userSocket, id, guestToken, loadAlert]);

  async function handleSaveDetails(e) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    setError('');
    try {
      const data = await sosApi.updateDetails(
        id,
        {
          emergencyType: form.emergencyType,
          peopleCount: Number(form.peopleCount) || 1,
          hasInjuries: form.hasInjuries,
          needsBlood: form.needsBlood,
          bloodGroupNeeded: form.needsBlood ? form.bloodGroupNeeded : '',
          descriptionText: form.descriptionText,
          guestName: form.guestName,
          guestEmail: form.guestEmail,
          guestPhone: form.guestPhone,
        },
        guestToken
      );
      setAlert(data.alert);
      setDispatches(data.dispatches || []);
      setSaveMsg('Details updated and sent to matching services.');
      showToast('Details updated.', 'success');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save details.'));
    } finally {
      setSaving(false);
    }
  }

  const responderMarkers = useMemo(() => {
    return dispatches
      .filter((d) => ['ACCEPTED', 'EN_ROUTE'].includes(d.status))
      .map((d) => {
        const live = livePositions[d.id];
        const loc = live?.location || d.responder?.location;
        if (!loc) return null;
        return {
          id: d.id,
          serviceType: d.serviceType,
          label: live?.responderName || d.responder?.name || d.serviceType,
          location: loc,
        };
      })
      .filter(Boolean);
  }, [dispatches, livePositions]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 space-y-4">
        <div className="h-10 w-48 rounded-xl bg-navy/10 skeleton-box" />
        <div className="h-80 w-full rounded-card bg-white border border-navy/10 skeleton-box" />
        <div className="h-64 w-full rounded-card bg-white border border-navy/10 skeleton-box" />
      </div>
    );
  }

  if (!alert) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="bg-white border border-emergency rounded-card p-6 shadow-card space-y-3">
          <AlertTriangle className="w-10 h-10 text-emergency mx-auto" aria-hidden="true" />
          <p className="text-base font-medium text-navy">{error || 'Alert not found.'}</p>
          <Link
            to="/"
            className="min-h-[48px] inline-flex items-center justify-center px-5 rounded-xl bg-teal text-white font-semibold"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const policeNotified = dispatches.some((d) => d.serviceType === 'police' && d.status !== 'EXHAUSTED');

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-24 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="min-h-[48px] inline-flex items-center gap-1.5 text-base font-semibold text-navy/75 hover:text-navy"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          <span>Back</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="text-lg font-extrabold text-navy">{alert.shortCode}</span>
          <span
            className={`text-xs font-bold uppercase px-2.5 py-1 rounded-full ${
              alert.severity === 'critical'
                ? 'bg-emergency text-white'
                : alert.severity === 'high'
                  ? 'bg-amber/20 text-navy border border-amber'
                  : 'bg-teal/15 text-navy border border-teal/40'
            }`}
          >
            {alert.severity}
          </span>
        </div>

        <a
          href="tel:112"
          className="min-h-[48px] inline-flex items-center gap-2 text-base font-bold bg-emergency hover:bg-emergency/90 text-white px-4 rounded-xl shadow-sm"
        >
          <PhoneCall className="w-4 h-4" aria-hidden="true" />
          Call 112
        </a>
      </div>

      {/* Auto-Record Voice Banner */}
      {(autoPhase === 'countdown' ||
        autoPhase === 'recording' ||
        autoPhase === 'sending' ||
        autoNote) && (
        <section
          role="status"
          className={`rounded-card border p-4 space-y-2.5 shadow-card ${
            autoPhase === 'recording'
              ? 'bg-emergency/10 border-emergency'
              : autoPhase === 'error'
                ? 'bg-amber/15 border-amber'
                : 'bg-white border-teal'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-navy">
              <Mic
                className={`w-5 h-5 ${
                  autoPhase === 'recording' ? 'text-emergency' : 'text-teal'
                }`}
                aria-hidden="true"
              />
              {autoPhase === 'countdown' && `Voice recording starts in ${countdownSec}s…`}
              {autoPhase === 'recording' &&
                `Listening (${recordSecLeft}s left) — speak what happened`}
              {autoPhase === 'sending' && 'Sending audio & routing units…'}
              {autoPhase === 'done' && 'Voice note sent'}
              {autoPhase === 'error' && 'Voice note notice'}
              {autoPhase === 'idle' && 'Audio recorder'}
            </div>

            {autoPhase === 'countdown' && (
              <button
                type="button"
                onClick={cancelAutoRecording}
                className="min-h-[40px] px-3 text-sm font-semibold text-navy underline"
              >
                Cancel
              </button>
            )}

            {autoPhase === 'recording' && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={stopAutoRecordingAndSend}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-bold bg-emergency text-white px-4 rounded-xl"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                  Stop &amp; Send
                </button>
                <button
                  type="button"
                  onClick={cancelAutoRecording}
                  className="min-h-[44px] px-3 text-sm font-semibold text-navy"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {liveTranscript && (
            <p className="text-base bg-surface border border-navy/10 rounded-xl p-3 text-navy">
              &ldquo;{liveTranscript}&rdquo;
            </p>
          )}
          {autoNote && <p className="text-sm text-navy/80">{autoNote}</p>}
        </section>
      )}

      {/* Full-Width Honest Status Timeline */}
      <section className="bg-white border border-navy/10 rounded-card p-6 shadow-card space-y-5">
        <div className="flex items-center gap-2.5">
          {alert.status === 'ACCEPTED' || alert.status === 'COMPLETED' ? (
            <CheckCircle2 className="w-6 h-6 text-safe shrink-0" aria-hidden="true" />
          ) : (
            <Clock className="w-6 h-6 text-amber shrink-0" aria-hidden="true" />
          )}
          <h1 className="text-xl font-bold text-navy">
            {alert.status === 'COMPLETED'
              ? 'Response completed'
              : alert.status === 'ACCEPTED'
                ? 'Help accepted'
                : 'Waiting for a responder to accept'}
          </h1>
        </div>

        <StatusStepper status={alert.status} policeNotified={policeNotified} />

        {alert.aiTriage?.status === 'done' && (
          <div className="bg-surface border border-teal/40 rounded-xl p-4 text-sm text-navy space-y-1">
            <div className="font-bold text-teal inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Auto-Triage ({alert.aiTriage.language?.toUpperCase() || 'EN'}) •{' '}
              {alert.aiTriage.suggestedType?.replace('_', ' ')}
            </div>
            <p className="text-navy/80">{alert.aiTriage.summary}</p>
          </div>
        )}
      </section>

      {/* Live Map */}
      <MapView alerts={[alert]} responders={responderMarkers} heightClass="h-72" zoom={14} />

      {/* Services Notified */}
      <section className="bg-white border border-navy/10 rounded-card p-6 shadow-card space-y-3">
        <h2 className="text-lg font-bold text-navy">Services Notified</h2>
        {dispatches.length === 0 ? (
          <p className="text-base text-navy/65">Routing to nearest units...</p>
        ) : (
          <div className="space-y-2.5">
            {dispatches.map((d) => {
              const live = livePositions[d.id];
              const loc = live?.location || d.responder?.location;
              const isAccepted = ['ACCEPTED', 'EN_ROUTE', 'COMPLETED'].includes(d.status);

              return (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-4 rounded-xl bg-surface border border-navy/10"
                >
                  <div className="space-y-0.5">
                    <span className="text-base font-bold text-navy block">
                      {ROLE_LABELS[d.serviceType] || d.serviceType}
                    </span>
                    {d.responder?.name ? (
                      <span className="text-sm text-navy/75 block">
                        {d.responder.name}
                        {isAccepted && d.responder.phone ? ` • ${d.responder.phone}` : ''}
                      </span>
                    ) : d.serviceType === 'donor' && d.status === 'PENDING' ? (
                      <span className="text-sm text-navy/60 block">
                        Donor details stay hidden until accepted
                      </span>
                    ) : null}
                    {isAccepted && loc && (
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-teal">
                        <Navigation className="w-4 h-4" aria-hidden="true" />
                        {formatDistance(loc, alert.location)}
                        {live ? ' (live)' : ''}
                      </span>
                    )}
                  </div>

                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border ${
                      d.status === 'PENDING'
                        ? 'bg-amber/20 text-navy border-amber'
                        : d.status === 'EXHAUSTED'
                          ? 'bg-emergency/15 text-navy border-emergency'
                          : 'bg-safe/15 text-navy border-safe'
                    }`}
                  >
                    {d.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Optional Details Form (Large buttons, never required) */}
      <section className="bg-white border border-navy/10 rounded-card p-6 shadow-card space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-navy">Optional details</h2>
            <p className="text-sm text-navy/70">
              Your location is already sent. Add more only if it is safe to do so.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { code: 'hi-IN', label: 'HI' },
              { code: 'en-IN', label: 'EN' },
              { code: 'bn-IN', label: 'BN' },
            ].map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setSpeechLang(lang.code)}
                className={`min-h-[40px] px-3 text-xs font-bold rounded-xl border ${
                  speechLang === lang.code
                    ? 'bg-teal text-white border-teal'
                    : 'bg-surface text-navy border-navy/15'
                }`}
              >
                {lang.label}
              </button>
            ))}
            <button
              type="button"
              disabled={autoPhase === 'recording' || autoPhase === 'sending'}
              onClick={startAutoRecording}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-bold bg-navy hover:bg-navy/90 text-white px-3.5 rounded-xl disabled:opacity-50"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              Speak
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-emergency/10 border border-emergency text-navy text-sm rounded-xl p-3.5"
          >
            {error}
          </div>
        )}
        {saveMsg && (
          <div
            role="status"
            className="bg-safe/15 border border-safe text-navy text-sm rounded-xl p-3.5"
          >
            {saveMsg}
          </div>
        )}

        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sos-type" className="block text-sm font-semibold text-navy mb-1">
                Emergency type
              </label>
              <select
                id="sos-type"
                value={form.emergencyType}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, emergencyType: e.target.value }))
                }
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3.5 text-base bg-white text-navy"
              >
                {EMERGENCY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sos-people" className="block text-sm font-semibold text-navy mb-1">
                People affected
              </label>
              <input
                id="sos-people"
                type="number"
                min={1}
                max={1000}
                value={form.peopleCount}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, peopleCount: e.target.value }))
                }
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3.5 text-base text-navy"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="min-h-[48px] px-4 rounded-xl border border-navy/15 bg-surface flex items-center gap-2.5 cursor-pointer text-base font-medium text-navy">
              <input
                type="checkbox"
                checked={form.hasInjuries}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, hasInjuries: e.target.checked }))
                }
                className="w-5 h-5 accent-teal"
              />
              <span>Injuries</span>
            </label>

            <label className="min-h-[48px] px-4 rounded-xl border border-navy/15 bg-surface flex items-center gap-2.5 cursor-pointer text-base font-medium text-navy">
              <input
                type="checkbox"
                checked={form.needsBlood}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, needsBlood: e.target.checked }))
                }
                className="w-5 h-5 accent-teal"
              />
              <span>Needs blood</span>
            </label>
          </div>

          {(form.needsBlood || form.emergencyType === 'blood_request') && (
            <div>
              <label htmlFor="sos-bg" className="block text-sm font-semibold text-navy mb-1">
                Blood group needed
              </label>
              <select
                id="sos-bg"
                value={form.bloodGroupNeeded}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, bloodGroupNeeded: e.target.value }))
                }
                className="w-full sm:w-52 min-h-[48px] rounded-xl border border-navy/20 px-3.5 text-base bg-white text-navy"
              >
                <option value="">Select blood group</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="sos-name" className="block text-sm font-semibold text-navy mb-1">
                Name
              </label>
              <input
                id="sos-name"
                type="text"
                value={form.guestName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, guestName: e.target.value }))
                }
                placeholder="Your name"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3.5 text-base text-navy"
              />
            </div>
            <div>
              <label htmlFor="sos-email" className="block text-sm font-semibold text-navy mb-1">
                Email
              </label>
              <input
                id="sos-email"
                type="email"
                value={form.guestEmail}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, guestEmail: e.target.value }))
                }
                placeholder="Your email"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3.5 text-base text-navy"
              />
            </div>
            <div>
              <label htmlFor="sos-phone" className="block text-sm font-semibold text-navy mb-1">
                Phone
              </label>
              <input
                id="sos-phone"
                type="tel"
                value={form.guestPhone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, guestPhone: e.target.value }))
                }
                placeholder="Callback phone"
                className="w-full min-h-[48px] rounded-xl border border-navy/20 px-3.5 text-base text-navy"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sos-note" className="block text-sm font-semibold text-navy mb-1">
              Note (English / Hindi / Bengali)
            </label>
            <textarea
              id="sos-note"
              rows={3}
              maxLength={1000}
              value={form.descriptionText}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, descriptionText: e.target.value }))
              }
              placeholder='Example: "aag lagi hai" or "2 people injured near station"'
              className="w-full rounded-xl border border-navy/20 px-3.5 py-3 text-base text-navy"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 bg-teal hover:bg-teal/90 text-white font-bold text-base rounded-xl shadow-sm disabled:opacity-60"
          >
            <Save className="w-5 h-5" aria-hidden="true" />
            {saving ? 'Sending...' : 'Send Details'}
          </button>
        </form>

        <div className="pt-2 space-y-2">
          <VoiceRecorder
            alertId={id}
            guestToken={guestToken}
            onUploaded={(updatedAlert) => setAlert(updatedAlert)}
          />
          {alert.hasVoiceNote && (
            <div className="text-sm text-navy/75">
              Attached voice note:
              <VoiceNotePlayer alertId={id} guestToken={guestToken} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
