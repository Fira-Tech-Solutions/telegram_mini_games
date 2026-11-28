import { useState, useEffect, useCallback } from 'react';
import {
  searchUsers,
  getAdminUserDetail,
  freezeUser,
  unfreezeUser,
  banUser,
  type AdminUserListItem,
  type AdminUserDetail,
} from '../../api/client';

function PinModal({
  open,
  onClose,
  onSubmit,
  title,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (pin: string) => void;
  title: string;
}) {
  const [pin, setPin] = useState('');
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="w-full max-w-xs rounded-xl p-6 space-y-4" style={{ backgroundColor: 'var(--card-bg)' }} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-center">{title}</h3>
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter PIN"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 text-white text-center text-xl tracking-[0.5em] font-mono"
        />
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 p-3 rounded-lg border border-gray-700 text-sm">Cancel</button>
          <button
            onClick={() => { if (pin.length >= 4) onSubmit(pin); }}
            disabled={pin.length < 4}
            className="flex-1 p-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-40"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({
  open,
  title,
  message,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onCancel}>
      <div className="w-full max-w-xs rounded-xl p-6 space-y-4" style={{ backgroundColor: 'var(--card-bg)' }} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-center">{title}</h3>
        <p className="text-sm opacity-60 text-center">{message}</p>
        <div className="flex gap-2">
          <button onClick={onCancel} className="flex-1 p-3 rounded-lg border border-gray-700 text-sm">Cancel</button>
          <button onClick={onConfirm} className="flex-1 p-3 rounded-lg bg-red-500 text-white text-sm font-medium">Confirm</button>
        </div>
      </div>
    </div>
  );
}

function UserDetailModal({
  user,
  onClose,
  onRefresh,
}: {
  user: AdminUserDetail;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [reason, setReason] = useState('');
  const [pinAction, setPinAction] = useState<'freeze' | 'unfreeze' | 'ban' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmAction, setConfirmAction] = useState<'freeze' | 'unfreeze' | 'ban' | null>(null);

  const statusColors: Record<string, string> = {
    active: '#22c55e',
    frozen: '#f59e0b',
    banned: '#ef4444',
  };

  const handleAction = async (pin: string, action: 'freeze' | 'unfreeze' | 'ban') => {
    setSubmitting(true);
    setError('');
    try {
      if (action === 'freeze') await freezeUser(user.id, reason.trim(), pin);
      else if (action === 'unfreeze') await unfreezeUser(user.id, pin);
      else if (action === 'ban') await banUser(user.id, reason.trim(), pin);
      onRefresh();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSubmitting(false);
      setPinAction(null);
      setReason('');
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-40 p-4" onClick={onClose}>
        <div className="w-full max-w-md max-h-[80vh] overflow-y-auto rounded-xl p-4 space-y-4" style={{ backgroundColor: 'var(--card-bg)' }} onClick={(e) => e.stopPropagation()}>
          <div className="flex justify-between items-center">
            <h3 className="font-bold">User Detail</h3>
            <button onClick={onClose} className="opacity-50 hover:opacity-100 text-xl">×</button>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="opacity-50">Name</span>
              <span>{user.username || user.firstName || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Balance</span>
              <span className="font-bold">{Number(user.balance).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Status</span>
              <span
                className="px-2 py-0.5 rounded-full text-xs font-medium"
                style={{
                  backgroundColor: (statusColors[user.status] || '#666') + '22',
                  color: statusColors[user.status] || '#999',
                }}
              >
                {user.status}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Transactions</span>
              <span>{user.transactionCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Created</span>
              <span>{new Date(user.createdAt).toLocaleDateString()}</span>
            </div>
          </div>

          {error && <p className="text-red-500 text-xs">{error}</p>}

          {/* Status toggle */}
          <div className="space-y-2 pt-2 border-t border-gray-800">
            <div className="text-xs opacity-50 mb-1">Action Reason</div>
            <input
              type="text"
              placeholder="Reason for action..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
            />
            <div className="flex gap-2 flex-wrap">
              {user.status !== 'frozen' && (
                <button
                  onClick={() => { if (reason.trim()) setConfirmAction('freeze'); }}
                  disabled={submitting || !reason.trim()}
                  className="flex-1 p-2 rounded-lg bg-yellow-500/20 text-yellow-400 text-sm font-medium disabled:opacity-40"
                >
                  Freeze
                </button>
              )}
              {user.status === 'frozen' && (
                <button
                  onClick={() => setConfirmAction('unfreeze')}
                  disabled={submitting}
                  className="flex-1 p-2 rounded-lg bg-green-500/20 text-green-400 text-sm font-medium disabled:opacity-40"
                >
                  Unfreeze
                </button>
              )}
              {user.status !== 'banned' && (
                <button
                  onClick={() => { if (reason.trim()) setConfirmAction('ban'); }}
                  disabled={submitting || !reason.trim()}
                  className="flex-1 p-2 rounded-lg bg-red-500/20 text-red-400 text-sm font-medium disabled:opacity-40"
                >
                  Ban
                </button>
              )}
            </div>
          </div>

          {/* Recent transactions */}
          {user.recentTransactions && user.recentTransactions.length > 0 && (
            <div className="pt-2 border-t border-gray-800">
              <div className="text-xs opacity-50 mb-2">Recent Transactions</div>
              <div className="space-y-1">
                {user.recentTransactions.slice(0, 5).map((tx) => (
                  <div key={tx.id} className="flex justify-between text-xs p-2 rounded-lg bg-gray-800/50">
                    <span className="capitalize opacity-60">{tx.type}</span>
                    <span className={tx.type === 'deposit' ? 'text-green-400' : 'text-red-400'}>
                      {tx.type === 'deposit' ? '+' : '-'}{Number(tx.amount).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <PinModal
        open={pinAction !== null}
        onClose={() => { setPinAction(null); setReason(''); }}
        onSubmit={(pin) => { if (pinAction) handleAction(pin, pinAction); }}
        title={pinAction === 'freeze' ? 'Freeze User' : pinAction === 'ban' ? 'Ban User' : 'Unfreeze User'}
      />
      <ConfirmModal
        open={confirmAction !== null}
        title={confirmAction === 'freeze' ? 'Freeze User?' : confirmAction === 'ban' ? 'Ban User?' : 'Unfreeze User?'}
        message={confirmAction === 'freeze' ? 'This will freeze the user account. Are you sure?' : confirmAction === 'ban' ? 'This will permanently ban the user. Are you sure?' : 'This will unfreeze the user account.'}
        onConfirm={() => { setPinAction(confirmAction); setConfirmAction(null); }}
        onCancel={() => { setConfirmAction(null); setReason(''); }}
      />
    </>
  );
}

export default function UsersSection() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<AdminUserListItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailUser, setDetailUser] = useState<AdminUserDetail | null>(null);
  const [searched, setSearched] = useState(false);

  const doSearch = useCallback(async (q: string, p: number, reset: boolean) => {
    if (!q.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await searchUsers(q.trim(), p, 20);
      setItems((prev) => (reset ? res.items : [...prev, ...res.items]));
      setTotalPages(res.totalPages);
      setSearched(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setPage(1);
    doSearch(query, 1, true);
  }, [query, doSearch]);

  const openDetail = async (user: AdminUserListItem) => {
    try {
      const detail = await getAdminUserDetail(user.id);
      setDetailUser(detail);
    } catch {
      setDetailUser(null);
    }
  };

  const statusColors: Record<string, string> = {
    active: '#22c55e',
    frozen: '#f59e0b',
    banned: '#ef4444',
  };

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">Users</h2>

      {/* Search */}
      <div className="relative">
        <input
          type="text"
          placeholder="Search users..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-sm pr-10"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 opacity-40">🔍</span>
      </div>

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* Results */}
      <div className="space-y-2">
        {items.map((user) => (
          <button
            key={user.id}
            onClick={() => openDetail(user)}
            className="w-full p-4 rounded-xl text-left flex items-center gap-3 hover:opacity-80 transition-opacity"
            style={{ backgroundColor: 'var(--card-bg)' }}
          >
            {user.photoUrl ? (
              <img src={user.photoUrl} alt="" className="w-10 h-10 rounded-full" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center text-sm font-bold">
                {(user.username || user.firstName || '?')[0].toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-sm truncate">
                  {user.username || user.firstName || 'Unknown'}
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0"
                  style={{
                    backgroundColor: (statusColors[user.status] || '#666') + '22',
                    color: statusColors[user.status] || '#999',
                  }}
                >
                  {user.status}
                </span>
              </div>
              <div className="text-xs opacity-50">
                {user.transactionCount} transactions
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="font-bold text-sm">{Number(user.balance).toLocaleString()}</div>
            </div>
            <span className="opacity-30 flex-shrink-0">›</span>
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-4 opacity-60">Loading...</div>}

      {!loading && searched && items.length === 0 && (
        <div className="text-center py-8 opacity-60">No users found</div>
      )}

      {!loading && page < totalPages && (
        <button
          onClick={() => { const next = page + 1; setPage(next); doSearch(query, next, false); }}
          className="w-full p-3 rounded-xl bg-gray-800 text-sm font-medium"
        >
          Load More
        </button>
      )}

      {detailUser && (
        <UserDetailModal
          user={detailUser}
          onClose={() => setDetailUser(null)}
          onRefresh={() => { setQuery((q) => q + ' '); setQuery((q) => q.trim()); }}
        />
      )}
    </div>
  );
}
