import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAdminOverview, type AdminOverview } from '../../api/client';

export default function OverviewSection() {
  const navigate = useNavigate();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getAdminOverview()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-4 opacity-60">Loading overview...</div>;
  if (error) return <div className="p-4 text-red-500">{error}</div>;
  if (!data) return null;

  const pendingTotal =
    data.pendingReviewCounts.deposits +
    data.pendingReviewCounts.withdrawals +
    data.pendingReviewCounts.unparsedSms;

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">Overview</h2>

      {/* Pending review banner */}
      {pendingTotal > 0 && (
        <button
          onClick={() => navigate('/admin/transactions')}
          className="w-full p-3 rounded-xl text-left flex items-center gap-3"
          style={{ backgroundColor: '#f59e0b22', border: '1px solid #f59e0b44' }}
        >
          <span className="text-2xl">⏳</span>
          <div className="flex-1">
            <div className="font-medium text-yellow-400">
              {pendingTotal} item{pendingTotal !== 1 ? 's' : ''} pending review
            </div>
            <div className="text-xs opacity-60">
              {data.pendingReviewCounts.deposits} deposits,{' '}
              {data.pendingReviewCounts.withdrawals} withdrawals,{' '}
              {data.pendingReviewCounts.unparsedSms} unparsed SMS
            </div>
          </div>
          <span className="opacity-40">→</span>
        </button>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
          <div className="text-xs opacity-50 mb-1">Total Balance</div>
          <div className="text-xl font-bold">{Number(data.totalBalance).toLocaleString()}</div>
        </div>
        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
          <div className="text-xs opacity-50 mb-1">Active Users (24h)</div>
          <div className="text-xl font-bold">{data.activeUsers24h}</div>
        </div>
        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
          <div className="text-xs opacity-50 mb-1">Today Deposits</div>
          <div className="text-xl font-bold text-green-400">
            {data.todayDeposits.count}
          </div>
          <div className="text-xs opacity-40">{Number(data.todayDeposits.totalAmount).toLocaleString()}</div>
        </div>
        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
          <div className="text-xs opacity-50 mb-1">Today Withdrawals</div>
          <div className="text-xl font-bold text-red-400">
            {data.todayWithdrawals.count}
          </div>
          <div className="text-xs opacity-40">{Number(data.todayWithdrawals.totalAmount).toLocaleString()}</div>
        </div>
      </div>

      {/* SMS Gateway status */}
      <div className="p-4 rounded-xl flex items-center gap-3" style={{ backgroundColor: 'var(--card-bg)' }}>
        <div
          className="w-3 h-3 rounded-full"
          style={{ backgroundColor: data.smsGatewayStatus.online ? '#22c55e' : '#ef4444' }}
        />
        <div className="flex-1">
          <div className="text-sm font-medium">SMS Gateway</div>
          <div className="text-xs opacity-50">
            {data.smsGatewayStatus.online
              ? `Online · Last ping ${data.smsGatewayStatus.lastPingAt ? new Date(data.smsGatewayStatus.lastPingAt).toLocaleTimeString() : 'never'}`
              : 'Offline'}
          </div>
        </div>
      </div>

      {/* Nav cards */}
      <div className="space-y-2">
        {[
          { label: 'Transactions', path: '/admin/transactions', count: pendingTotal },
          { label: 'Users', path: '/admin/users' },
          { label: 'Ledger', path: '/admin/ledger' },
          { label: 'Games', path: '/admin/games' },
          { label: 'SMS Gateway', path: '/admin/sms', count: data.pendingReviewCounts.unparsedSms },
          { label: 'Audit Log', path: '/admin/audit' },
          { label: 'Config', path: '/admin/config' },
        ].map((item) => (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            className="w-full p-3 rounded-xl text-left flex items-center gap-3 hover:opacity-80 transition-opacity"
            style={{ backgroundColor: 'var(--card-bg)' }}
          >
            <div className="flex-1 text-sm font-medium">{item.label}</div>
            {item.count !== undefined && item.count > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-400">
                {item.count}
              </span>
            )}
            <span className="opacity-40">→</span>
          </button>
        ))}
      </div>
    </div>
  );
}
