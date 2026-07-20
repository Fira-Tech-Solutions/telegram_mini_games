import { useState, useEffect, useCallback } from 'react';
import {
  getLedger,
  adjustBalance,
  getReconciliation,
  searchUsers,
  type LedgerEntry,
  type Reconciliation,
  type AdminUserListItem,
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

function AdjustModal({ onClose }: { onClose: () => void }) {
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState<AdminUserListItem[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUserListItem | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pinOpen, setPinOpen] = useState(false);

  const searchForUser = useCallback(async (q: string) => {
    if (q.length < 2) { setUserResults([]); return; }
    try {
      const res = await searchUsers(q, 1, 5);
      setUserResults(res.items);
    } catch {}
  }, []);

  useEffect(() => {
    const t = setTimeout(() => searchForUser(userQuery), 300);
    return () => clearTimeout(t);
  }, [userQuery, searchForUser]);

  const handlePinSubmit = async (pin: string) => {
    if (!selectedUser || !amount || !reason.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const val = parseFloat(amount);
      if (isNaN(val)) throw new Error('Invalid amount');
      await adjustBalance(selectedUser.id, val, reason.trim(), pin);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSubmitting(false);
      setPinOpen(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-40 p-4" onClick={onClose}>
        <div className="w-full max-w-md max-h-[80vh] overflow-y-auto rounded-xl p-4 space-y-4" style={{ backgroundColor: 'var(--card-bg)' }} onClick={(e) => e.stopPropagation()}>
          <div className="flex justify-between items-center">
            <h3 className="font-bold">Manual Balance Adjustment</h3>
            <button onClick={onClose} className="opacity-50 hover:opacity-100 text-xl">×</button>
          </div>

          {!selectedUser ? (
            <div>
              <div className="text-xs opacity-50 mb-1">Target User</div>
              <input
                type="text"
                placeholder="Search user..."
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
              />
              {userResults.length > 0 && (
                <div className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                  {userResults.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => { setSelectedUser(u); setUserQuery(''); }}
                      className="w-full p-2 rounded-lg bg-gray-800/50 text-left text-sm flex items-center gap-2 hover:bg-gray-700"
                    >
                      <span>{u.username || u.firstName || u.id.slice(0, 8)}</span>
                      <span className="ml-auto opacity-50 text-xs">{Number(u.balance).toLocaleString()}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-2 rounded-lg bg-gray-800/50 text-sm flex items-center gap-2">
                <span>{selectedUser.username || selectedUser.firstName}</span>
                <span className="ml-auto opacity-50 text-xs">Balance: {Number(selectedUser.balance).toLocaleString()}</span>
                <button onClick={() => setSelectedUser(null)} className="text-red-400 text-xs ml-2">✕</button>
              </div>

              <div>
                <div className="text-xs opacity-50 mb-1">Amount (negative to deduct)</div>
                <input
                  type="number"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
                />
              </div>

              <div>
                <div className="text-xs opacity-50 mb-1">Reason</div>
                <input
                  type="text"
                  placeholder="Reason for adjustment..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
                />
              </div>

              {error && <p className="text-red-500 text-xs">{error}</p>}

              <button
                onClick={() => { if (selectedUser && amount && reason.trim()) setPinOpen(true); }}
                disabled={!selectedUser || !amount || !reason.trim() || submitting}
                className="w-full p-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-40"
              >
                {submitting ? 'Processing...' : 'Submit Adjustment'}
              </button>
            </div>
          )}
        </div>
      </div>

      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSubmit={handlePinSubmit} title="Verify PIN" />
    </>
  );
}

export default function LedgerSection() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reconciliation, setReconciliation] = useState<Reconciliation | null>(null);
  const [showAdjust, setShowAdjust] = useState(false);

  // Filters
  const [userFilter, setUserFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const fetchData = useCallback(async (p: number, reset: boolean) => {
    setLoading(true);
    setError('');
    try {
      const res = await getLedger({
        userId: userFilter || undefined,
        type: typeFilter || undefined,
        page: p,
        limit: 20,
      });
      setEntries((prev) => (reset ? res.items : [...prev, ...res.items]));
      setTotalPages(res.totalPages);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, [userFilter, typeFilter]);

  useEffect(() => {
    setPage(1);
    fetchData(1, true);
    getReconciliation().then(setReconciliation).catch(() => {});
  }, [fetchData]);

  return (
    <div className="p-4 space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">Wallet & Ledger</h2>
        <button
          onClick={() => setShowAdjust(true)}
          className="px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium"
        >
          + Adjust
        </button>
      </div>

      {/* Reconciliation summary */}
      {reconciliation && (
        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
          <div className="text-xs opacity-50 mb-2">Reconciliation Summary</div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <div className="opacity-50 text-xs">Derived Balance</div>
              <div className="font-medium">{Number(reconciliation.expectedBalance).toLocaleString()}</div>
            </div>
            <div>
              <div className="opacity-50 text-xs">Actual Balance</div>
              <div className="font-medium">{Number(reconciliation.totalBalance).toLocaleString()}</div>
            </div>
          </div>
          {!reconciliation.isBalanced && (
            <div className="mt-2 p-2 rounded-lg bg-red-500/20 text-red-400 text-xs font-medium">
              ⚠ Discrepancy: {Number(reconciliation.discrepancy).toLocaleString()}
            </div>
          )}
          {reconciliation.isBalanced && (
            <div className="mt-2 p-2 rounded-lg bg-green-500/20 text-green-400 text-xs font-medium">
              ✓ Balanced
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['', 'deposit', 'withdrawal', 'bet', 'win', 'adjustment'] as const).map((val) => (
          <button
            key={val}
            onClick={() => setTypeFilter(val)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              typeFilter === val ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-800/50 text-gray-500'
            }`}
          >
            {val || 'All'}
          </button>
        ))}
      </div>

      <input
        type="text"
        placeholder="Filter by user ID..."
        value={userFilter}
        onChange={(e) => setUserFilter(e.target.value)}
        className="w-full p-2 rounded-xl bg-gray-800 border border-gray-700 text-sm"
      />

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* Ledger table */}
      <div className="space-y-2">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="p-3 rounded-xl text-sm"
            style={{ backgroundColor: 'var(--card-bg)' }}
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="font-medium truncate max-w-[120px]">
                  {entry.user.username || entry.user.firstName || 'User'}
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-medium capitalize"
                  style={{
                    backgroundColor:
                      entry.type === 'deposit' ? '#22c55e22'
                        : entry.type === 'withdrawal' ? '#ef444422'
                          : entry.type === 'bet' ? '#f59e0b22'
                            : entry.type === 'win' ? '#3b82f622'
                              : '#6b728022',
                    color:
                      entry.type === 'deposit' ? '#22c55e'
                        : entry.type === 'withdrawal' ? '#ef4444'
                          : entry.type === 'bet' ? '#f59e0b'
                            : entry.type === 'win' ? '#3b82f6'
                              : '#9ca3af',
                  }}
                >
                  {entry.type}
                </span>
              </div>
              <span className="text-xs opacity-40">{new Date(entry.createdAt).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className={Number(entry.amount) >= 0 ? 'text-green-400 font-medium' : 'text-red-400 font-medium'}>
                {Number(entry.amount) >= 0 ? '+' : ''}{Number(entry.amount).toLocaleString()}
              </span>
              <span className="text-xs opacity-40">Bal: {Number(entry.balanceAfter).toLocaleString()}</span>
            </div>
            {entry.reason && (
              <div className="text-xs opacity-40 mt-1">Reason: {entry.reason}</div>
            )}
          </div>
        ))}
      </div>

      {loading && <div className="text-center py-4 opacity-60">Loading...</div>}

      {!loading && entries.length === 0 && (
        <div className="text-center py-8 opacity-60">No entries found</div>
      )}

      {!loading && page < totalPages && (
        <button
          onClick={() => { const next = page + 1; setPage(next); fetchData(next, false); }}
          className="w-full p-3 rounded-xl bg-gray-800 text-sm font-medium"
        >
          Load More
        </button>
      )}

      {showAdjust && <AdjustModal onClose={() => setShowAdjust(false)} />}
    </div>
  );
}
