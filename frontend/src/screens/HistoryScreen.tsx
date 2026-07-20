import { useState, useEffect } from 'react';
import { getTransactions, type Transaction, type UserProfile } from '../api/client';

interface Props {
  user: UserProfile | null;
}

type HistoryTab = 'transactions' | 'games';

interface GameHistory {
  id: string;
  gameName: string;
  betAmount: string;
  payout: string;
  result: 'win' | 'loss' | 'pending';
  createdAt: string;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export default function HistoryScreen({ user: _user }: Props) {
  const [tab, setTab] = useState<HistoryTab>('transactions');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [gameHistory, setGameHistory] = useState<GameHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    if (tab === 'transactions') {
      getTransactions(1, 100)
        .then((data) => setTransactions(data.transactions))
        .catch(() => {})
        .finally(() => setLoading(false));
    } else {
      fetchGameHistory()
        .finally(() => setLoading(false));
    }
  }, [tab]);

  const fetchGameHistory = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`${API_URL}/api/users/me/bets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setGameHistory(data.bets || []);
      }
    } catch {
      setGameHistory([]);
    }
  };

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">History</h1>

      {/* Tabs */}
      <div className="flex mb-4 rounded-lg overflow-hidden" style={{ backgroundColor: 'var(--card-bg)' }}>
        <button
          className={`flex-1 py-2 text-sm font-medium ${
            tab === 'transactions' ? 'bg-blue-500 text-white' : ''
          }`}
          onClick={() => setTab('transactions')}
        >
          Transactions
        </button>
        <button
          className={`flex-1 py-2 text-sm font-medium ${
            tab === 'games' ? 'bg-blue-500 text-white' : ''
          }`}
          onClick={() => setTab('games')}
        >
          Game History
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-8 opacity-60">Loading...</div>
      ) : tab === 'transactions' ? (
        transactions.length === 0 ? (
          <div className="text-center py-8 opacity-60">No transactions yet</div>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="p-3 rounded-lg flex justify-between items-center"
                style={{ backgroundColor: 'var(--card-bg)' }}
              >
                <div>
                  <p className="text-sm font-medium capitalize">{tx.type}</p>
                  <p className="text-xs opacity-60">
                    {new Date(tx.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-sm font-medium ${
                      parseFloat(tx.amount) > 0 ? 'text-green-500' : 'text-red-500'
                    }`}
                  >
                    {parseFloat(tx.amount) > 0 ? '+' : ''}{parseFloat(tx.amount).toFixed(2)}
                  </p>
                  <p className={`text-xs ${tx.status === 'confirmed' ? 'text-green-500' : tx.status === 'pending' ? 'text-yellow-500' : 'text-red-500'}`}>
                    {tx.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )
      ) : gameHistory.length === 0 ? (
        <div className="text-center py-8 opacity-60">No game history yet</div>
      ) : (
        <div className="space-y-2">
          {gameHistory.map((game) => (
            <div
              key={game.id}
              className="p-3 rounded-lg flex justify-between items-center"
              style={{ backgroundColor: 'var(--card-bg)' }}
            >
              <div>
                <p className="text-sm font-medium">{game.gameName}</p>
                <p className="text-xs opacity-60">
                  {new Date(game.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <p
                  className={`text-sm font-medium ${
                    game.result === 'win' ? 'text-green-500' : game.result === 'loss' ? 'text-red-500' : 'text-yellow-500'
                  }`}
                >
                  {game.result === 'win' ? '+' : ''}{parseFloat(game.payout).toFixed(2)}
                </p>
                <p className="text-xs opacity-60">
                  Bet: ${parseFloat(game.betAmount).toFixed(2)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
