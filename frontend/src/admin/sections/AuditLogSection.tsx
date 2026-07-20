import { useState, useEffect, useCallback } from 'react';
import { getAuditLog, type AuditLogEntry } from '../../api/client';

export default function AuditLogSection() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [actionFilter, setActionFilter] = useState('');
  const [adminFilter, setAdminFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const fetchData = useCallback(async (p: number, reset: boolean) => {
    setLoading(true);
    setError('');
    try {
      const res = await getAuditLog({
        action: actionFilter || undefined,
        adminId: adminFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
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
  }, [actionFilter, adminFilter, dateFrom, dateTo]);

  useEffect(() => {
    setPage(1);
    fetchData(1, true);
  }, [fetchData]);

  const actionTypes = [
    'transaction.approve',
    'transaction.reject',
    'user.freeze',
    'user.unfreeze',
    'user.ban',
    'ledger.adjust',
    'config.update',
    'sms.manual_match',
  ];

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">Audit Log</h2>

      {/* Filters */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="flex-1 p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
          >
            <option value="">All actions</option>
            {actionTypes.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Admin ID"
            value={adminFilter}
            onChange={(e) => setAdminFilter(e.target.value)}
            className="w-32 p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="flex-1 p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
            placeholder="From"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="flex-1 p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
            placeholder="To"
          />
        </div>
      </div>

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* Log entries */}
      <div className="space-y-2">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="p-3 rounded-xl text-sm"
            style={{ backgroundColor: 'var(--card-bg)' }}
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-xs">
                  {entry.admin?.username || 'System'}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-800 text-gray-400">
                  {entry.action}
                </span>
              </div>
              <span className="text-xs opacity-40">{new Date(entry.createdAt).toLocaleString()}</span>
            </div>
            {entry.targetId && (
              <div className="text-xs opacity-50">Target: {entry.targetId}</div>
            )}
            {entry.reason && (
              <div className="text-xs opacity-50">Reason: {entry.reason}</div>
            )}
          </div>
        ))}
      </div>

      {loading && <div className="text-center py-4 opacity-60">Loading...</div>}

      {!loading && entries.length === 0 && (
        <div className="text-center py-8 opacity-60">No audit log entries found</div>
      )}

      {!loading && page < totalPages && (
        <button
          onClick={() => { const next = page + 1; setPage(next); fetchData(next, false); }}
          className="w-full p-3 rounded-xl bg-gray-800 text-sm font-medium"
        >
          Load More
        </button>
      )}
    </div>
  );
}
