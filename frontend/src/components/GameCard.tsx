import { useNavigate } from 'react-router-dom';
import type { Game } from '../api/client';

const GAME_ROUTES: Record<string, string> = {
  'coin-flip': '/games/coin-flip',
};

interface Props {
  game: Game;
}

export default function GameCard({ game }: Props) {
  const navigate = useNavigate();
  const route = GAME_ROUTES[game.slug];

  return (
    <div
      className="p-4 rounded-xl cursor-pointer transition-transform hover:scale-105"
      style={{ backgroundColor: 'var(--card-bg)' }}
      onClick={() => {
        if (route) {
          navigate(route);
        } else {
          alert(`Game "${game.displayName}" coming soon!`);
        }
      }}
    >
      {game.iconUrl ? (
        <img src={game.iconUrl} alt={game.displayName} className="w-12 h-12 mb-2" />
      ) : (
        <div
          className="w-12 h-12 mb-2 rounded-lg flex items-center justify-center text-white text-xl font-bold"
          style={{
            backgroundColor:
              game.slug === 'coin-flip'
                ? '#f59e0b'
                : game.slug === 'dice'
                  ? '#8b5cf6'
                  : game.slug === 'crash'
                    ? '#ef4444'
                    : game.slug === 'slots'
                      ? '#22c55e'
                      : '#3b82f6',
          }}
        >
          {game.displayName[0]}
        </div>
      )}
      <h3 className="font-medium text-sm">{game.displayName}</h3>
      {game.description && (
        <p className="text-xs opacity-60 mt-1 line-clamp-2">{game.description}</p>
      )}
    </div>
  );
}
