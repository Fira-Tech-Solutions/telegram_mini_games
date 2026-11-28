import { useNavigate } from 'react-router-dom';
import type { Game } from '../api/client';

export const GAME_ROUTES: Record<string, string> = {
  'coin-flip': '/games/coin-flip',
};

interface Props {
  game: Game;
  onComingSoon?: (game: Game) => void;
}

export default function GameCard({ game, onComingSoon }: Props) {
  const navigate = useNavigate();
  const route = GAME_ROUTES[game.slug];
  const isImplemented = Boolean(route);

  const handleClick = () => {
    if (route) {
      navigate(route);
    } else if (onComingSoon) {
      onComingSoon(game);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="group relative flex flex-col text-left rounded-2xl overflow-hidden transition-transform duration-150 active:scale-95 hover:scale-[1.02] focus:outline-none focus:ring-2"
      style={{
        backgroundColor: 'var(--card-bg)',
        // @ts-expect-error CSS custom property for focus ring
        '--tw-ring-color': 'var(--accent)',
      }}
    >
      <div className="relative w-full aspect-square overflow-hidden bg-black/10">
        {game.iconUrl ? (
          <img
            src={game.iconUrl}
            alt={game.displayName}
            loading="eager"
            decoding="async"
            width={400}
            height={400}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center text-white"
            style={{
              background:
                game.slug === 'coin-flip'
                  ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                  : 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
            }}
          >
            <span className="text-5xl mb-1">{game.slug === 'coin-flip' ? '🪙' : game.displayName[0]}</span>
            <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
              {game.slug === 'coin-flip' ? '1.95x Payout' : game.displayName}
            </span>
          </div>
        )}

        {!isImplemented && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-black/70 text-white backdrop-blur-sm">
            Soon
          </span>
        )}
      </div>

      <div className="p-3">
        <h3 className="font-semibold text-sm leading-tight">{game.displayName}</h3>
        {game.description && (
          <p className="text-xs opacity-60 mt-1 line-clamp-2">{game.description}</p>
        )}
      </div>
    </button>
  );
}
