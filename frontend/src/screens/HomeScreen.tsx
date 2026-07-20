import { useState, useEffect } from 'react';
import { getGames, type Game, type UserProfile } from '../api/client';
import GameCard from '../components/GameCard';

interface Props {
  user: UserProfile | null;
}

export default function HomeScreen({ user }: Props) {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getGames()
      .then(setGames)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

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
        {user?.photoUrl && (
          <img
            src={user.photoUrl}
            alt="Profile"
            className="w-10 h-10 rounded-full border-2"
            style={{ borderColor: 'var(--accent)' }}
          />
        )}
      </div>

      <h2 className="text-lg font-semibold mb-3">Games</h2>

      {loading ? (
        <div className="text-center py-8 opacity-60">Loading games...</div>
      ) : games.length === 0 ? (
        <div className="text-center py-8 opacity-60">No games available yet</div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {games.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </div>
  );
}
