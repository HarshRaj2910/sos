import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Tent, HeartHandshake } from 'lucide-react';
import { shelterApi, checkInApi } from '../api/disasterApi.js';
import { extractErrorMessage } from '../api/client.js';

export function AdminSheltersPanel() {
  const [shelters, setShelters] = useState([]);
  const [checkIns, setCheckIns] = useState([]);
  const [form, setForm] = useState({
    name: '',
    address: '',
    type: 'flood',
    capacity: 200,
    occupancy: 0,
    contactPhone: '',
    lat: '22.5726',
    lng: '88.3639',
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [sData, cData] = await Promise.all([shelterApi.list(), checkInApi.list()]);
      setShelters(sData.shelters || []);
      setCheckIns(cData.checkIns || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load shelters or check-ins.'));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await shelterApi.create({
        name: form.name.trim(),
        address: form.address.trim(),
        type: form.type,
        capacity: Number(form.capacity),
        occupancy: Number(form.occupancy),
        isOpen: true,
        contactPhone: form.contactPhone.trim(),
        lat: Number(form.lat),
        lng: Number(form.lng),
      });
      setForm((p) => ({ ...p, name: '', address: '', contactPhone: '', occupancy: 0 }));
      setMsg('Shelter added.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add shelter.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleOpen(shelter) {
    try {
      await shelterApi.update(shelter.id, { isOpen: !shelter.isOpen });
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleDelete(id) {
    try {
      await shelterApi.remove(id);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
          {error}
        </div>
      )}
      {msg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg p-3">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
      >
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <Tent className="w-5 h-5 text-emerald-600" />
          Add Emergency Shelter
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            placeholder="Shelter Name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Address"
            value={form.address}
            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="flood">Flood Shelter</option>
            <option value="cyclone">Cyclone Shelter</option>
            <option value="medical">Medical Camp</option>
            <option value="general">General</option>
          </select>
          <input
            type="tel"
            placeholder="Contact Phone (simulated)"
            value={form.contactPhone}
            onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={1}
            required
            placeholder="Capacity"
            value={form.capacity}
            onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            required
            placeholder="Current Occupancy"
            value={form.occupancy}
            onChange={(e) => setForm((p) => ({ ...p, occupancy: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="any"
            required
            placeholder="Latitude"
            value={form.lat}
            onChange={(e) => setForm((p) => ({ ...p, lat: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="any"
            required
            placeholder="Longitude"
            value={form.lng}
            onChange={(e) => setForm((p) => ({ ...p, lng: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          {saving ? 'Adding...' : 'Add Shelter'}
        </button>
      </form>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
          <h3 className="font-bold text-slate-900">Shelters ({shelters.length})</h3>
          {shelters.length === 0 ? (
            <p className="text-sm text-slate-500">No shelters yet.</p>
          ) : (
            <div className="space-y-2">
              {shelters.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 block">{s.name}</span>
                    <span className="text-slate-600">
                      {s.type} • {s.availableSpots}/{s.capacity} open
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleOpen(s)}
                      className={`font-bold px-2.5 py-1 rounded-full ${
                        s.isOpen
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {s.isOpen ? 'OPEN' : 'CLOSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(s.id)}
                      className="text-slate-400 hover:text-red-600"
                      title="Delete shelter"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <HeartHandshake className="w-4 h-4 text-emerald-600" />
            Recent &ldquo;I Am Safe&rdquo; Check-Ins ({checkIns.length})
          </div>
          {checkIns.length === 0 ? (
            <p className="text-sm text-slate-500">No check-ins recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {checkIns.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 text-xs space-y-0.5"
                >
                  <div className="font-bold text-slate-900">
                    {c.name} {c.phone ? `• ${c.phone}` : ''}
                  </div>
                  <div className="text-slate-700">{c.message}</div>
                  <div className="text-slate-500">
                    {c.shelter?.name ? `At: ${c.shelter.name} • ` : ''}
                    {new Date(c.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
