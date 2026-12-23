import { useState } from 'react';
import { Droplets, Save } from 'lucide-react';
import { sosApi } from '../api/sosApi.js';
import { extractErrorMessage } from '../api/client.js';
import { BLOOD_GROUPS } from '../constants/roles.js';

export function BloodStockCard({ initialStock, onUpdated }) {
  const [stock, setStock] = useState(() =>
    BLOOD_GROUPS.reduce((acc, bg) => {
      acc[bg] = Number(initialStock?.[bg] ?? 0);
      return acc;
    }, {})
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const normalized = BLOOD_GROUPS.reduce((acc, bg) => {
        acc[bg] = Math.max(0, Math.floor(Number(stock[bg]) || 0));
        return acc;
      }, {});
      const data = await sosApi.updateBloodStock(normalized);
      setMessage('Blood stock saved.');
      if (onUpdated) onUpdated(data.user);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update blood stock.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-rose-200 rounded-2xl p-5 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Droplets className="w-5 h-5 text-rose-600" />
          <h2 className="font-bold text-slate-900">Blood Bank Stock (Units)</h2>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-lg disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Stock'}
        </button>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
        {BLOOD_GROUPS.map((bg) => (
          <label
            key={bg}
            className="bg-rose-50/50 border border-rose-200 rounded-xl p-2 text-center space-y-1"
          >
            <span className="block text-xs font-extrabold text-rose-700">{bg}</span>
            <input
              type="number"
              min={0}
              max={10000}
              value={stock[bg]}
              onChange={(e) =>
                setStock((prev) => ({ ...prev, [bg]: e.target.value }))
              }
              className="w-full text-center rounded-md border border-slate-300 py-1 text-xs bg-white"
            />
          </label>
        ))}
      </div>

      {message && <p className="text-xs text-emerald-700 font-medium">{message}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
