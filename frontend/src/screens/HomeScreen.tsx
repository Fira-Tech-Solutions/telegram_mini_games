import { useState, useEffect, useCallback } from 'react';
import { getGames, type Game, type UserProfile } from '../api/client';
import GameCard from '../components/GameCard';

interface Props {
  user: UserProfile | null;
}

export default function HomeScreen({ user }: Props) {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comingSoonGame, setComingSoonGame] = useState<Game | null>(null);

  const loadGames = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getGames();
      setGames(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load games');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  return (
    <div className="p-4">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Casino</h1>
          {user && (
            <p className="text-sm opacity-60">
              Welcome, {user.firstName || user.username || 'Player'}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {user && (
            <div
              className="px-3 py-1.5 rounded-full text-xs font-semibold"
              style={{ backgroundColor: 'var(--card-bg)' }}
            >
              {Number(user.balance).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              ETB
            </div>
          )}
          {user?.photoUrl && (
            <img
              src={user.photoUrl}
              alt="Profile"
              className="w-10 h-10 rounded-full border-2"
              style={{ borderColor: 'var(--accent)' }}
            />
          )}
        </div>
      </div>

      <h2 className="text-lg font-semibold mb-3">Games</h2>

      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="aspect-square rounded-2xl animate-pulse opacity-50"
              style={{ backgroundColor: 'var(--card-bg)' }}
            />
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-8">
          <p className="text-sm text-red-500 mb-3">{error}</p>
          <button
            type="button"
            onClick={loadGames}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Retry
          </button>
        </div>
      ) : games.length === 0 ? (
        <div className="text-center py-8 opacity-60">No games available yet</div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {games.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              onComingSoon={setComingSoonGame}
            />
          ))}
        </div>
      )}

      {comingSoonGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setComingSoonGame(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl p-5 text-center shadow-xl"
            style={{ backgroundColor: 'var(--card-bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {comingSoonGame.iconUrl && (
              <img
                src={comingSoonGame.iconUrl}
                alt={comingSoonGame.displayName}
                className="w-24 h-24 mx-auto mb-3 rounded-xl object-cover"
              />
            )}
            <h3 className="text-lg font-bold">{comingSoonGame.displayName}</h3>
            <p className="text-sm opacity-75 mt-1 mb-4">
              Coming soon! This game is currently under development.
            </p>
            <button
              type="button"
              onClick={() => setComingSoonGame(null)}
              className="w-full py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
