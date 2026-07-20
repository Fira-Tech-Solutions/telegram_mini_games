import { useState, useEffect, useCallback } from 'react';
import {
  getPendingTransactions,
  getTransactionDetail,
  approveTransaction,
  rejectTransaction,
  type PendingTransaction,
  type TransactionDetail,
} from '../../api/client';

type Tab = '' | 'deposit' | 'withdrawal';
type StatusFilter = '' | 'pending_match' | 'manual_review' | 'unmatched' | 'flagged_duplicate';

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

function DetailModal({
  tx,
  onClose,
}: {
  tx: TransactionDetail;
  onClose: () => void;
}) {
  const [pin, setPin] = useState('');
  const [pinAction, setPinAction] = useState<'approve' | 'reject' | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleApprove = async (p: string) => {
    setSubmitting(true);
    setError('');
    try {
      await approveTransaction(tx.id, p);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSubmitting(false);
      setPinAction(null);
      setPin('');
    }
  };

  const handleReject = async (p: string) => {
    if (!rejectReason.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await rejectTransaction(tx.id, rejectReason.trim(), p);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSubmitting(false);
      setPinAction(null);
      setPin('');
    }
  };

  const statusColors: Record<string, string> = {
    pending_match: '#3b82f6',
    manual_review: '#f59e0b',
    unmatched: '#ef4444',
    flagged_duplicate: '#ef4444',
    confirmed: '#22c55e',
    approved: '#22c55e',
    rejected: '#ef4444',
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-40 p-4" onClick={onClose}>
        <div className="w-full max-w-md max-h-[80vh] overflow-y-auto rounded-xl p-4 space-y-4" style={{ backgroundColor: 'var(--card-bg)' }} onClick={(e) => e.stopPropagation()}>
          <div className="flex justify-between items-center">
            <h3 className="font-bold">Transaction Detail</h3>
            <button onClick={onClose} className="opacity-50 hover:opacity-100 text-xl">×</button>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="opacity-50">User</span>
              <span>{tx.user.username || tx.user.firstName || tx.id.slice(0, 8)}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Amount</span>
              <span className="font-bold">{Number(tx.amount).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Type</span>
              <span className="capitalize">{tx.type}</span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-50">Status</span>
              <span
                className="px-2 py-0.5 rounded-full text-xs font-medium"
                style={{
                  backgroundColor: (statusColors[tx.status] || '#666') + '22',
                  color: statusColors[tx.status] || '#999',
                }}
              >
                {tx.status}
              </span>
            </div>
            {tx.paymentMethod && (
              <div className="flex justify-between">
                <span className="opacity-50">Payment</span>
                <span>{tx.paymentMethod}{tx.paymentRef ? ` · ${tx.paymentRef}` : ''}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="opacity-50">Created</span>
              <span>{new Date(tx.createdAt).toLocaleString()}</span>
            </div>
          </div>

          {/* Proof display */}
          {tx.depositRequest && (
            <div className="space-y-2 pt-2 border-t border-gray-800">
              {tx.depositRequest.claimedAmount && (
                <div className="flex justify-between text-sm">
                  <span className="opacity-50">Claimed Amount</span>
                  <span>{Number(tx.depositRequest.claimedAmount).toLocaleString()}</span>
                </div>
              )}
              {tx.depositRequest.userSmsText && (
                <div>
                  <div className="text-xs opacity-50 mb-1">SMS Text</div>
                  <div className="p-3 rounded-lg bg-gray-800 text-xs font-mono whitespace-pre-wrap break-all">
                    {tx.depositRequest.userSmsText}
                  </div>
                </div>
              )}
              {tx.depositRequest.proofFileUrl && (
                <div>
                  <div className="text-xs opacity-50 mb-1">Screenshot</div>
                  <img src={tx.depositRequest.proofFileUrl} alt="Proof" className="rounded-lg max-h-48 object-contain bg-gray-800" />
                </div>
              )}
              {tx.matchedSms && (
                <div>
                  <div className="text-xs opacity-50 mb-1">Matched Bank SMS</div>
                  <div className="p-3 rounded-lg bg-gray-800 text-xs font-mono whitespace-pre-wrap break-all">
                    {tx.matchedSms.body}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && <p className="text-red-500 text-xs">{error}</p>}

          {tx.status === 'manual_review' || tx.status === 'pending_match' || tx.status === 'unmatched' ? (
            <div className="space-y-2 pt-2 border-t border-gray-800">
              <div className="text-xs opacity-50 mb-1">Reject Reason (required)</div>
              <input
                type="text"
                placeholder="Reason for rejection..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setPinAction('reject')}
                  disabled={!rejectReason.trim() || submitting}
                  className="flex-1 p-3 rounded-lg bg-red-500/20 text-red-400 font-medium text-sm disabled:opacity-40"
                >
                  Reject
                </button>
                <button
                  onClick={() => setPinAction('approve')}
                  disabled={submitting}
                  className="flex-1 p-3 rounded-lg bg-green-500/20 text-green-400 font-medium text-sm disabled:opacity-40"
                >
                  Approve
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <PinModal
        open={pinAction === 'approve'}
        onClose={() => { setPinAction(null); setPin(''); }}
        onSubmit={handleApprove}
        title="Approve Transaction"
      />
      <PinModal
        open={pinAction === 'reject'}
        onClose={() => { setPinAction(null); setPin(''); }}
        onSubmit={handleReject}
        title="Reject Transaction"
      />
    </>
  );
}

function ageFromNow(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  return `${Math.floor(hrs / 24)}d ${hrs % 24}h`;
}

export default function TransactionsSection() {
  const [tab, setTab] = useState<Tab>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PendingTransaction[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailTx, setDetailTx] = useState<TransactionDetail | null>(null);

  const fetchData = useCallback(async (p: number, reset: boolean) => {
    setLoading(true);
    setError('');
    try {
      const res = await getPendingTransactions(tab || undefined, statusFilter || undefined, p, 20);
      setItems((prev) => (reset ? res.items : [...prev, ...res.items]));
      setTotalPages(res.totalPages);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter]);

  useEffect(() => {
    setPage(1);
    fetchData(1, true);
  }, [fetchData]);

  const loadMore = () => {
    const next = page + 1;
    setPage(next);
    fetchData(next, false);
  };

  const openDetail = async (tx: PendingTransaction) => {
    try {
      const detail = await getTransactionDetail(tx.id);
      setDetailTx(detail);
    } catch {
      setDetailTx({ ...tx } as TransactionDetail);
    }
  };

  const statusColors: Record<string, string> = {
    pending_match: '#3b82f6',
    manual_review: '#f59e0b',
    unmatched: '#ef4444',
    flagged_duplicate: '#ef4444',
    confirmed: '#22c55e',
    approved: '#22c55e',
    rejected: '#ef4444',
  };

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">Transactions</h2>

      {/* Type tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {([['', 'All'], ['deposit', 'Deposits'], ['withdrawal', 'Withdrawals']] as const).map(([val, label]) => (
          <button
            key={val}
            onClick={() => setTab(val)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              tab === val ? 'bg-blue-500 text-white' : 'bg-gray-800 text-gray-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Status filters */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {([
          ['', 'All'],
          ['pending_match', 'Pending Match'],
          ['manual_review', 'Manual Review'],
          ['unmatched', 'Unmatched'],
          ['flagged_duplicate', 'Flagged'],
        ] as const).map(([val, label]) => (
          <button
            key={val}
            onClick={() => setStatusFilter(val)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              statusFilter === val ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-800/50 text-gray-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* Card list */}
      <div className="space-y-2">
        {items.map((tx) => (
          <button
            key={tx.id}
            onClick={() => openDetail(tx)}
            className="w-full p-4 rounded-xl text-left flex items-center gap-3 hover:opacity-80 transition-opacity"
            style={{ backgroundColor: 'var(--card-bg)' }}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-sm truncate">
                  {tx.user.username || tx.user.firstName || 'User'}
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0"
                  style={{
                    backgroundColor: (statusColors[tx.status] || '#666') + '22',
                    color: statusColors[tx.status] || '#999',
                  }}
                >
                  {tx.status}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs opacity-50">
                <span className="capitalize">{tx.type}</span>
                {tx.paymentMethod && <span>· {tx.paymentMethod}</span>}
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="font-bold text-sm">{Number(tx.amount).toLocaleString()}</div>
              <div className="text-xs opacity-40">{ageFromNow(tx.createdAt)}</div>
            </div>
            <span className="opacity-30 flex-shrink-0">›</span>
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-4 opacity-60">Loading...</div>}

      {!loading && items.length === 0 && (
        <div className="text-center py-8 opacity-60">No transactions found</div>
      )}

      {!loading && page < totalPages && (
        <button onClick={loadMore} className="w-full p-3 rounded-xl bg-gray-800 text-sm font-medium">
          Load More
        </button>
      )}

      {detailTx && <DetailModal tx={detailTx} onClose={() => setDetailTx(null)} />}
    </div>
  );
}
