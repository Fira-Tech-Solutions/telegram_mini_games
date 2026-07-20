import { useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getAuthToken } from '../api/client';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const AMOUNTS = [10, 25, 50, 100, 250, 500];

export default function CoinFlip() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [choice, setChoice] = useState<'heads' | 'tails'>('heads');
  const [betAmount, setBetAmount] = useState<number>(10);
  const [customAmount, setCustomAmount] = useState('');
  const [isFlipping, setIsFlipping] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [balance, setBalance] = useState<string>(user?.balance || '0');
  const [error, setError] = useState('');
  const coinRef = useRef<HTMLDivElement>(null);

  const play = useCallback(async () => {
    const amount = customAmount ? parseFloat(customAmount) : betAmount;
    if (!amount || amount < 10 || amount > 10000) {
      setError('Bet must be between 10 and 10,000');
      return;
    }

    setError('');
    setIsFlipping(true);
    setResult(null);

    try {
      const token = getAuthToken();
      const res = await fetch(`${API_URL}/api/games/coin-flip/bet`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount, choice }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || 'Failed to place bet');
      }

      const data = await res.json();

      // Wait for flip animation
      await new Promise((r) => setTimeout(r, 1500));

      setResult(data);
      setBalance(data.balance);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsFlipping(false);
    }
  }, [choice, betAmount, customAmount]);

  const coinSide = result ? result.flipResult : choice;
  const isHeads = coinSide === 'heads';

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg)' }}>
      {/* Header */}
      <div className="flex items-center p-4 border-b" style={{ borderColor: 'var(--accent)' }}>
        <button onClick={() => navigate('/games')} className="mr-3 p-1">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 className="text-xl font-bold">Coin Flip</h1>
        <div className="ml-auto text-sm opacity-70">
          Balance: <span className="font-bold">{parseFloat(balance).toLocaleString()} ETB</span>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-6">
        {/* Coin */}
        <div
          ref={coinRef}
          className={`w-32 h-32 rounded-full flex items-center justify-center text-4xl font-bold mb-8 transition-transform duration-1000 ${
            isFlipping ? 'animate-spin' : ''
          } ${result ? (result.won ? 'scale-110' : 'scale-90') : ''}`}
          style={{
            background: isFlipping
              ? 'linear-gradient(135deg, #fbbf24, #f59e0b)'
              : result?.won
                ? 'linear-gradient(135deg, #22c55e, #16a34a)'
                : 'linear-gradient(135deg, #ef4444, #dc2626)',
            color: '#fff',
            boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
          }}
        >
          {isFlipping ? '?' : isHeads ? 'H' : 'T'}
        </div>

        {/* Result message */}
        {result && (
          <div className={`text-center mb-6 ${result.won ? 'text-green-400' : 'text-red-400'}`}>
            <div className="text-2xl font-bold mb-1">
              {result.won ? `You Won ${parseFloat(result.payout).toLocaleString()} ETB!` : 'You Lost!'}
            </div>
            <div className="text-sm opacity-70">
              Coin landed on {result.flipResult.toUpperCase()} — you chose {result.choice.toUpperCase()}
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="text-red-400 text-sm mb-4 text-center">{error}</div>
        )}

        {/* Choice buttons */}
        <div className="flex gap-4 mb-6">
          <button
            onClick={() => setChoice('heads')}
            disabled={isFlipping}
            className={`px-8 py-3 rounded-xl font-bold text-lg transition-all ${
              choice === 'heads'
                ? 'bg-yellow-500 text-white scale-105'
                : 'bg-gray-700 text-gray-300'
            }`}
          >
            Heads
          </button>
          <button
            onClick={() => setChoice('tails')}
            disabled={isFlipping}
            className={`px-8 py-3 rounded-xl font-bold text-lg transition-all ${
              choice === 'tails'
                ? 'bg-yellow-500 text-white scale-105'
                : 'bg-gray-700 text-gray-300'
            }`}
          >
            Tails
          </button>
        </div>

        {/* Bet amounts */}
        <div className="grid grid-cols-3 gap-2 mb-4 w-full max-w-xs">
          {AMOUNTS.map((amt) => (
            <button
              key={amt}
              onClick={() => { setBetAmount(amt); setCustomAmount(''); }}
              disabled={isFlipping}
              className={`py-2 rounded-lg font-medium text-sm transition-all ${
                betAmount === amt && !customAmount
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-700 text-gray-300'
              }`}
            >
              {amt.toLocaleString()}
            </button>
          ))}
        </div>

        {/* Custom amount */}
        <div className="w-full max-w-xs mb-6">
          <input
            type="number"
            placeholder="Custom amount (10 - 10,000)"
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value)}
            disabled={isFlipping}
            min={10}
            max={10000}
            className="w-full px-4 py-2 rounded-lg bg-gray-700 text-white text-center placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Play button */}
        <button
          onClick={play}
          disabled={isFlipping}
          className={`w-full max-w-xs py-4 rounded-xl font-bold text-xl transition-all ${
            isFlipping
              ? 'bg-gray-600 cursor-not-allowed'
              : 'bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 active:scale-95'
          } text-white`}
        >
          {isFlipping ? 'Flipping...' : `Bet ${customAmount || betAmount} ETB`}
        </button>

        {/* Payout info */}
        <div className="mt-4 text-xs opacity-50 text-center">
          Payout: 1.95x • House edge: 5%
        </div>
      </div>
    </div>
  );
}
