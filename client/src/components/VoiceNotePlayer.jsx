import { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { sosApi } from '../api/sosApi.js';

/**
 * Fetches protected voice note audio via Axios (using JWT or x-guest-token header)
 * so secret tokens never appear inside URL query strings.
 */
export function VoiceNotePlayer({ alertId, guestToken = null }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  async function handleLoad() {
    setLoading(true);
    setError('');
    try {
      const blob = await sosApi.fetchVoiceNoteBlob(alertId, guestToken);
      const nextUrl = URL.createObjectURL(blob);
      setUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch {
      setError('Could not load voice note.');
    } finally {
      setLoading(false);
    }
  }

  if (url) {
    return <audio controls autoPlay src={url} className="w-full h-9 mt-2" />;
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={handleLoad}
        disabled={loading}
        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg"
      >
        <Volume2 className="w-3.5 h-3.5" />
        {loading ? 'Loading audio...' : 'Play Voice Note'}
      </button>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
