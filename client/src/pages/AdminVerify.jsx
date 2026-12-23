import { useEffect, useState, useCallback } from 'react';
import {
  Check,
  X,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Activity,
  MessageSquare,
  Send,
  Tent,
  Radio,
} from 'lucide-react';
import { adminApi } from '../api/authApi.js';
import { smsApi } from '../api/smsApi.js';
import { extractErrorMessage } from '../api/client.js';
import { useSocket } from '../context/SocketContext.jsx';
import { ROLE_LABELS, OTP_REQUIRED_ROLES } from '../constants/roles.js';
import { EMERGENCY_LABEL_MAP, SEVERITY_STYLES } from '../constants/emergencies.js';
import { createClientEventId } from '../services/geolocation.js';
import { AdminSheltersPanel } from '../components/AdminSheltersPanel.jsx';

export function AdminVerify() {
  const { socket } = useSocket();
  const [tab, setTab] = useState('verify'); // 'verify' | 'onduty' | 'ops' | 'sms' | 'shelters'
  const [opsFilter, setOpsFilter] = useState('all'); // 'all' | 'active' | 'escalated'

  // Verification tab state
  const [responders, setResponders] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  // Ops / Escalations tab state
  const [overview, setOverview] = useState(null);
  const [liveEscalations, setLiveEscalations] = useState([]);

  // Simulated SMS Gateway tab state
  const [smsLogs, setSmsLogs] = useState([]);
  const [smsPhone, setSmsPhone] = useState('+919876543210');
  const [smsBody, setSmsBody] = useState(
    `SOS|id=${createClientEventId().slice(0, 18)}|lat=22.57260|lng=88.36390|t=flood`
  );
  const [smsSending, setSmsSending] = useState(false);
  const [smsMsg, setSmsMsg] = useState('');

  const [error, setError] = useState('');

  const loadResponders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = filter === 'all' ? {} : { status: filter };
      const data = await adminApi.listResponders(params);
      setResponders(data.responders);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load responder accounts.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  const loadOverview = useCallback(async () => {
    try {
      const data = await adminApi.getOverview();
      setOverview(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load live overview.'));
    }
  }, []);

  const loadSmsLogs = useCallback(async () => {
    try {
      const data = await smsApi.listLogs();
      setSmsLogs(data.logs || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load simulated SMS logs.'));
    }
  }, []);

  useEffect(() => {
    loadResponders();
    loadOverview();
    loadSmsLogs();
  }, [loadResponders, loadOverview, loadSmsLogs]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleEscalation = (evt) => {
      setLiveEscalations((prev) => [evt, ...prev].slice(0, 20));
      loadOverview();
    };

    const handleNewSos = () => {
      loadOverview();
    };

    const handleSms = () => {
      loadSmsLogs();
      loadOverview();
    };

    socket.on('admin:escalation', handleEscalation);
    socket.on('admin:new_sos', handleNewSos);
    socket.on('sos:status_updated', handleNewSos);
    socket.on('admin:sms_received', handleSms);

    return () => {
      socket.off('admin:escalation', handleEscalation);
      socket.off('admin:new_sos', handleNewSos);
      socket.off('sos:status_updated', handleNewSos);
      socket.off('admin:sms_received', handleSms);
    };
  }, [socket, loadOverview, loadSmsLogs]);

  async function handleDecision(id, status) {
    setBusyId(id);
    setError('');
    try {
      await adminApi.verifyResponder(id, {
        status,
        note:
          status === 'approved'
            ? 'Verified for simulated demo operations.'
            : 'Rejected by admin.',
      });
      await Promise.all([loadResponders(), loadOverview()]);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId('');
    }
  }

  async function handleTestSmsSubmit(e) {
    e.preventDefault();
    setSmsSending(true);
    setSmsMsg('');
    setError('');
    try {
      const data = await smsApi.sendInboundSimulated({
        fromNumber: smsPhone,
        rawBody: smsBody,
      });
      setSmsMsg(data.message);
      await Promise.all([loadSmsLogs(), loadOverview()]);
    } catch (err) {
      setError(extractErrorMessage(err, 'SMS parse/delivery failed.'));
      loadSmsLogs();
    } finally {
      setSmsSending(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-8 h-8 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Admin Operations</h1>
            <p className="text-sm text-slate-600">
              Verify responder accounts, monitor escalations, and test the simulated SMS
              gateway.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            loadResponders();
            loadOverview();
            loadSmsLogs();
          }}
          className="inline-flex items-center gap-2 text-sm font-medium bg-white border border-slate-300 hover:bg-slate-50 px-3.5 py-2 rounded-lg self-start"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Interactive Clickable KPI Cards */}
      {overview?.stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setFilter('pending');
              setTab('verify');
            }}
            className={`text-left bg-white border rounded-xl p-4 transition duration-150 hover:shadow-md hover:-translate-y-0.5 hover:border-amber-400 cursor-pointer ${
              tab === 'verify' && filter === 'pending'
                ? 'border-amber-500 ring-2 ring-amber-200'
                : 'border-slate-200'
            }`}
          >
            <span className="text-xs font-medium text-slate-600 block">
              Pending Approvals
            </span>
            <p className="text-2xl font-extrabold text-amber-600 mt-0.5">
              {overview.stats.pendingResponders}
            </p>
            <span className="text-[11px] font-semibold text-amber-700">
              Click to review →
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('onduty')}
            className={`text-left bg-white border rounded-xl p-4 transition duration-150 hover:shadow-md hover:-translate-y-0.5 hover:border-emerald-400 cursor-pointer ${
              tab === 'onduty'
                ? 'border-emerald-500 ring-2 ring-emerald-200'
                : 'border-slate-200'
            }`}
          >
            <span className="text-xs font-medium text-slate-600 block">
              ON DUTY Units
            </span>
            <p className="text-2xl font-extrabold text-emerald-600 mt-0.5">
              {overview.stats.onlineResponders}
            </p>
            <span className="text-[11px] font-semibold text-emerald-700">
              Click to see who →
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpsFilter('active');
              setTab('ops');
            }}
            className={`text-left bg-white border rounded-xl p-4 transition duration-150 hover:shadow-md hover:-translate-y-0.5 hover:border-red-400 cursor-pointer ${
              tab === 'ops' && opsFilter === 'active'
                ? 'border-red-500 ring-2 ring-red-200'
                : 'border-slate-200'
            }`}
          >
            <span className="text-xs font-medium text-slate-600 block">
              Active SOS Alerts
            </span>
            <p className="text-2xl font-extrabold text-red-600 mt-0.5">
              {overview.stats.activeAlerts}
            </p>
            <span className="text-[11px] font-semibold text-red-700">
              Click to inspect →
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpsFilter('escalated');
              setTab('ops');
            }}
            className={`text-left bg-white border rounded-xl p-4 transition duration-150 hover:shadow-md hover:-translate-y-0.5 hover:border-indigo-400 cursor-pointer ${
              tab === 'ops' && opsFilter === 'escalated'
                ? 'border-indigo-500 ring-2 ring-indigo-200'
                : 'border-slate-200'
            }`}
          >
            <span className="text-xs font-medium text-slate-600 block">
              Escalated / Exhausted
            </span>
            <p className="text-2xl font-extrabold text-indigo-600 mt-0.5">
              {overview.stats.escalatedCount}
            </p>
            <span className="text-[11px] font-semibold text-indigo-700">
              Click to view →
            </span>
          </button>
        </div>
      )}

      {/* Main Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('verify')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === 'verify'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Verify Accounts
        </button>
        <button
          type="button"
          onClick={() => setTab('onduty')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === 'onduty'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Radio className="w-4 h-4 text-emerald-500" />
          On-Duty Units ({overview?.onDutyUnits?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setOpsFilter('all');
            setTab('ops');
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === 'ops'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-4 h-4" />
          Live Alerts &amp; Escalations
        </button>
        <button
          type="button"
          onClick={() => setTab('sms')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold ${
            tab === 'sms'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          SMS Simulator ({smsLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('shelters')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold ${
            tab === 'shelters'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Tent className="w-4 h-4" />
          Shelters &amp; Safe List
        </button>
      </div>

      {liveEscalations.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <AlertTriangle className="w-4 h-4" />
            Live Escalation Feed
          </div>
          {liveEscalations.slice(0, 3).map((e, idx) => (
            <p key={`${e.dispatchId}-${idx}`} className="text-xs text-amber-900">
              <strong>{e.shortCode}</strong> ({e.serviceType}) — {e.reason} →{' '}
              {e.status === 'EXHAUSTED'
                ? 'NO UNITS LEFT!'
                : `Alerted ${e.assignedName || 'next unit'} (Esc #${e.escalationLevel})`}
            </p>
          ))}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
          {error}
        </div>
      )}

      {tab === 'verify' && (
        <div className="space-y-4">
          <div className="flex gap-2 flex-wrap">
            {['pending', 'approved', 'rejected', 'all'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium capitalize transition ${
                  filter === f
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Loading accounts...
            </div>
          ) : responders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No {filter === 'all' ? '' : filter} responder accounts found.
            </div>
          ) : (
            <div className="space-y-3">
              {responders.map((acct) => (
                <div
                  key={acct.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">
                        {acct.organizationName || acct.name}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {ROLE_LABELS[acct.role] || acct.role}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${
                          acct.verificationStatus === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : acct.verificationStatus === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {acct.verificationStatus}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      Contact: {acct.name} • {acct.phone || 'No phone'} • {acct.email}
                    </p>
                    <p className="text-xs text-slate-500">
                      {acct.donorDetails
                        ? `Blood Group: ${acct.donorDetails.bloodGroup} • `
                        : ''}
                      {acct.location
                        ? `GPS: ${acct.location.lat.toFixed(4)}, ${acct.location.lng.toFixed(4)}`
                        : 'No GPS coordinates yet'}
                    </p>
                    {OTP_REQUIRED_ROLES.includes(acct.role) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            acct.emailVerified
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          Email OTP: {acct.emailVerified ? 'Verified ✓' : 'Unverified'}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            acct.phoneVerified
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          Phone OTP: {acct.phoneVerified ? 'Verified ✓' : 'Unverified'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {acct.verificationStatus !== 'approved' && (() => {
                      const otpBlocked =
                        OTP_REQUIRED_ROLES.includes(acct.role) &&
                        (!acct.emailVerified || !acct.phoneVerified);
                      return (
                        <button
                          type="button"
                          disabled={busyId === acct.id || otpBlocked}
                          title={
                            otpBlocked
                              ? 'Responder must verify both Email OTP and Phone OTP before approval.'
                              : 'Approve responder'
                          }
                          onClick={() => handleDecision(acct.id, 'approved')}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Check className="w-4 h-4" />
                          {otpBlocked ? 'Awaiting OTP' : 'Approve'}
                        </button>
                      );
                    })()}
                    {acct.verificationStatus !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busyId === acct.id}
                        onClick={() => handleDecision(acct.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3.5 py-2 rounded-lg disabled:opacity-60"
                      >
                        <X className="w-4 h-4" />
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'onduty' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="font-bold text-slate-900">
                Currently ON DUTY Units ({overview?.onDutyUnits?.length ?? 0})
              </h2>
              <p className="text-xs text-slate-500">
                Verified responders eligible to receive live SOS alerts right now.
              </p>
            </div>
          </div>

          {!overview?.onDutyUnits?.length ? (
            <div className="text-center py-8 text-sm text-slate-500">
              No verified responders are currently ON DUTY.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {overview.onDutyUnits.map((unit) => (
                <div
                  key={unit.id}
                  className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 transition space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {unit.organizationName || unit.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                      ON DUTY
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-indigo-700">
                    {ROLE_LABELS[unit.role] || unit.role}
                    {unit.donorDetails ? ` • Blood Group: ${unit.donorDetails.bloodGroup}` : ''}
                  </div>
                  <div className="text-xs text-slate-600">
                    {unit.name} • {unit.phone || 'No phone'} • {unit.email}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {unit.location
                      ? `GPS: ${unit.location.lat.toFixed(4)}, ${unit.location.lng.toFixed(4)}`
                      : 'No GPS saved yet (fallback routing)'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'ops' && (() => {
        const allAlerts = overview?.recentAlerts || [];
        const shownAlerts =
          opsFilter === 'active'
            ? allAlerts.filter((a) => a.status !== 'COMPLETED')
            : allAlerts;

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'all', label: `All Alerts (${allAlerts.length})` },
                {
                  key: 'active',
                  label: `Active Only (${allAlerts.filter((a) => a.status !== 'COMPLETED').length})`,
                },
                {
                  key: 'escalated',
                  label: `Escalations (${overview?.escalations?.length || 0})`,
                },
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setOpsFilter(chip.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    opsFilter === chip.key
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              {opsFilter !== 'escalated' && (
                <div
                  className={`bg-white border border-slate-200 rounded-2xl p-5 space-y-3 ${
                    opsFilter === 'active' ? 'lg:col-span-2 ring-2 ring-red-100 border-red-300' : ''
                  }`}
                >
                  <h2 className="font-bold text-slate-900">
                    {opsFilter === 'active' ? 'Active SOS Alerts' : 'Recent SOS Alerts'} ({shownAlerts.length})
                  </h2>
                  {!shownAlerts.length ? (
                    <p className="text-sm text-slate-500">
                      {opsFilter === 'active'
                        ? 'No active SOS alerts right now.'
                        : 'No SOS alerts recorded yet.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {shownAlerts.map((a) => (
                        <div
                          key={a.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between gap-2 text-sm"
                        >
                          <div>
                            <span className="font-bold text-slate-900">{a.shortCode}</span>
                            <span className="text-xs text-slate-500 block">
                              {EMERGENCY_LABEL_MAP[a.emergencyType] || a.emergencyType} •{' '}
                              {a.peopleCount} ppl • via {a.source}
                            </span>
                            {a.aiTriage?.status === 'done' && (
                              <span className="text-[11px] text-indigo-700 block mt-0.5">
                                AI: {a.aiTriage.summary}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                SEVERITY_STYLES[a.severity] || SEVERITY_STYLES.high
                              }`}
                            >
                              {a.severity}
                            </span>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                              {a.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {opsFilter !== 'active' && (
                <div
                  className={`bg-white border border-slate-200 rounded-2xl p-5 space-y-3 ${
                    opsFilter === 'escalated'
                      ? 'lg:col-span-2 ring-2 ring-indigo-100 border-indigo-300'
                      : ''
                  }`}
                >
                  <h2 className="font-bold text-slate-900">
                    Escalations &amp; Exhausted Dispatches ({overview?.escalations?.length || 0})
                  </h2>
                  {!overview?.escalations?.length ? (
                    <p className="text-sm text-slate-500">
                      No escalations yet. If nobody accepts within 60s, they appear here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {overview.escalations.map((e) => (
                        <div
                          key={e.id}
                          className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 transition text-sm space-y-0.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">
                              {e.shortCode} • {ROLE_LABELS[e.serviceType] || e.serviceType}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                e.status === 'EXHAUSTED'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {e.status} (Esc #{e.escalationLevel})
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            Current unit: {e.assignedName || 'None available'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'sms' && (
        <div className="space-y-5">
          <form
            onSubmit={handleTestSmsSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm"
          >
            <h2 className="font-bold text-slate-900">
              Simulate Inbound Android SMS Fallback
            </h2>
            <p className="text-xs text-slate-500">
              Paste or edit a compact SMS payload. Sending the same <code>id=</code>{' '}
              twice tests duplicate protection (logged as <code>DUPLICATE_IGNORED</code>).
            </p>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="tel"
                value={smsPhone}
                onChange={(e) => setSmsPhone(e.target.value)}
                placeholder="Sender phone"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={smsBody}
                onChange={(e) => setSmsBody(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={smsSending}
                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {smsSending ? 'Injecting...' : 'Inject Simulated SMS'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSmsBody(
                    `SOS|id=${createClientEventId().slice(0, 18)}|lat=22.57260|lng=88.36390|t=flood`
                  )
                }
                className="text-xs font-semibold border border-slate-300 px-3 py-2 rounded-lg hover:bg-slate-50"
              >
                Generate New SMS ID
              </button>
            </div>
            {smsMsg && (
              <p className="text-xs font-medium text-emerald-700">{smsMsg}</p>
            )}
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
            <h2 className="font-bold text-slate-900">
              Simulated SMS Gateway Inbox ({smsLogs.length})
            </h2>
            {smsLogs.length === 0 ? (
              <p className="text-sm text-slate-500">
                No simulated SMS messages received yet.
              </p>
            ) : (
              <div className="space-y-2">
                {smsLogs.map((log) => (
                  <div
                    key={log._id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">
                        From: {log.fromNumber}{' '}
                        {log.shortCode ? `→ ${log.shortCode}` : ''}
                      </span>
                      <span
                        className={`font-bold px-2 py-0.5 rounded-full ${
                          log.status === 'RECEIVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'DUPLICATE_IGNORED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {log.status}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      {log.rawBody}
                    </div>
                    <div className="text-slate-500">
                      {log.note} • {new Date(log.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'shelters' && <AdminSheltersPanel />}
    </div>
  );
}
