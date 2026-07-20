import { useState, useEffect, useCallback } from 'react';
import {
  getAdminGames,
  updateGame,
  type AdminGame,
} from '../../api/client';

export default function GamesSection() {
  const [games, setGames] = useState<AdminGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSort, setEditSort] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchGames = useCallback(async () => {
    setLoading(true);
    try {
      setGames(await getAdminGames());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchGames(); }, [fetchGames]);

  const handleStatusToggle = async (game: AdminGame, newStatus: string) => {
    try {
      await updateGame(game.id, { status: newStatus });
      setGames((prev) => prev.map((g) => g.id === game.id ? { ...g, status: newStatus } : g));
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to update');
    }
  };

  const handleSaveEdit = async (game: AdminGame) => {
    setSaving(true);
    try {
      const data: { displayName?: string; sortOrder?: number } = {};
      if (editName.trim() && editName !== game.displayName) data.displayName = editName.trim();
      if (editSort !== '' && parseInt(editSort) !== game.sortOrder) data.sortOrder = parseInt(editSort);
      if (Object.keys(data).length === 0) { setEditingId(null); return; }
      await updateGame(game.id, data);
      setGames((prev) => prev.map((g) => g.id === game.id ? { ...g, ...data } : g));
      setEditingId(null);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const statusOptions = ['active', 'maintenance', 'disabled'];
  const statusColors: Record<string, string> = {
    active: '#22c55e',
    maintenance: '#f59e0b',
    disabled: '#ef4444',
  };

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">Games</h2>

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {loading ? (
        <div className="text-center py-8 opacity-60">Loading games...</div>
      ) : (
        <div className="space-y-3">
          {games.map((game) => (
            <div
              key={game.id}
              className="p-4 rounded-xl"
              style={{ backgroundColor: 'var(--card-bg)' }}
            >
              {editingId === game.id ? (
                <div className="space-y-2">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs opacity-50">Editing</span>
                    <button onClick={() => setEditingId(null)} className="text-xs text-gray-400">Cancel</button>
                  </div>
                  <div>
                    <div className="text-xs opacity-50 mb-1">Display Name</div>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
                    />
                  </div>
                  <div>
                    <div className="text-xs opacity-50 mb-1">Sort Order</div>
                    <input
                      type="number"
                      value={editSort}
                      onChange={(e) => setEditSort(e.target.value)}
                      className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
                    />
                  </div>
                  <button
                    onClick={() => handleSaveEdit(game)}
                    disabled={saving}
                    className="w-full p-2 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-40"
                  >
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex-1">
                      <div className="font-medium">{game.displayName}</div>
                      <div className="text-xs opacity-50">{game.slug}</div>
                    </div>
                    <div className="flex gap-1">
                      {statusOptions.map((s) => (
                        <button
                          key={s}
                          onClick={() => handleStatusToggle(game, s)}
                          className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                            game.status === s ? 'text-white' : 'opacity-40 hover:opacity-70'
                          }`}
                          style={{
                            backgroundColor: game.status === s ? (statusColors[s] || '#666') : 'transparent',
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-gray-800/50">
                      <div className="opacity-50">24h Bets</div>
                      <div className="font-medium">{game.stats24h.betCount} · {Number(game.stats24h.betAmount).toLocaleString()}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-gray-800/50">
                      <div className="opacity-50">24h Win Rate</div>
                      <div className="font-medium">
                        {game.stats24h.betCount > 0 ? `${((game.stats24h.winCount / game.stats24h.betCount) * 100).toFixed(1)}%` : '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-gray-800/50">
                      <div className="opacity-50">7d Bets</div>
                      <div className="font-medium">{game.stats7d.betCount} · {Number(game.stats7d.betAmount).toLocaleString()}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-gray-800/50">
                      <div className="opacity-50">7d Win Rate</div>
                      <div className="font-medium">
                        {game.stats7d.betCount > 0 ? `${((game.stats7d.winCount / game.stats7d.betCount) * 100).toFixed(1)}%` : '—'}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setEditingId(game.id);
                      setEditName(game.displayName);
                      setEditSort(String(game.sortOrder));
                    }}
                    className="mt-2 text-xs text-blue-400 opacity-60 hover:opacity-100"
                  >
                    Edit name & order
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
