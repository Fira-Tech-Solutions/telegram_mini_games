import { useState, useEffect, useCallback } from 'react';
import {
  getSmsStatus,
  getSmsUnparsed,
  getSmsLog,
  manualMatchSms,
  type SmsGatewayStatus,
  type RawSmsLog,
} from '../../api/client';

type SmsTab = 'unparsed' | 'recent' | 'manual';

export default function SmsSection() {
  const [status, setStatus] = useState<SmsGatewayStatus | null>(null);
  const [tab, setTab] = useState<SmsTab>('unparsed');
  const [unparsed, setUnparsed] = useState<RawSmsLog[]>([]);
  const [recent, setRecent] = useState<RawSmsLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [manualSelectedSms, setManualSelectedSms] = useState<RawSmsLog | null>(null);
  const [manualDepositId, setManualDepositId] = useState('');
  const [matchResult, setMatchResult] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);

  useEffect(() => {
    getSmsStatus().then(setStatus).catch(() => {});
  }, []);

  const fetchTabData = useCallback(async (tab: SmsTab) => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'unparsed') {
        setUnparsed(await getSmsUnparsed(50));
      } else {
        setRecent(await getSmsLog(undefined, 50));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTabData(tab);
  }, [tab, fetchTabData]);

  const handleManualMatch = async () => {
    if (!manualSelectedSms || !manualDepositId.trim()) return;
    setMatchLoading(true);
    setMatchResult('');
    try {
      await manualMatchSms(manualSelectedSms.id, manualDepositId.trim());
      setMatchResult('Matched successfully!');
      setManualSelectedSms(null);
      setManualDepositId('');
      fetchTabData(tab);
    } catch (e) {
      setMatchResult(e instanceof Error ? e.message : 'Match failed');
    } finally {
      setMatchLoading(false);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">SMS Gateway</h2>

      {/* Gateway status */}
      {status && (
        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: status.online ? '#22c55e' : '#ef4444' }}
            />
            <div className="flex-1">
              <div className="font-medium text-sm">{status.online ? 'Online' : 'Offline'}</div>
              <div className="text-xs opacity-50">
                {status.lastPingAt ? `Last ping: ${new Date(status.lastPingAt).toLocaleTimeString()}` : 'No ping yet'}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2 rounded-lg bg-gray-800/50">
              <div className="opacity-50">24h Received</div>
              <div className="font-medium">{status.totals24h.total}</div>
            </div>
            <div className="p-2 rounded-lg bg-gray-800/50">
              <div className="opacity-50">24h Matched</div>
              <div className="font-medium">{status.totals24h.matched}</div>
            </div>
            <div className="p-2 rounded-lg bg-gray-800/50">
              <div className="opacity-50">Unparsed</div>
              <div className="font-medium">{status.unparsedCount}</div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2">
        {([
          ['unparsed', 'Unparsed'],
          ['recent', 'Recent Matches'],
          ['manual', 'Manual Match'],
        ] as const).map(([val, label]) => (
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

      {error && <p className="text-red-500 text-sm">{error}</p>}

      {/* Content */}
      {loading ? (
        <div className="text-center py-8 opacity-60">Loading...</div>
      ) : (
        <>
          {/* Unparsed */}
          {tab === 'unparsed' && (
            <div className="space-y-2">
              {unparsed.length === 0 && (
                <div className="text-center py-8 opacity-60">No unparsed SMS</div>
              )}
              {unparsed.map((sms) => (
                <div
                  key={sms.id}
                  className="p-3 rounded-xl text-sm"
                  style={{ backgroundColor: 'var(--card-bg)' }}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-medium text-xs">{sms.sender}</span>
                    <span className="text-xs opacity-40">{new Date(sms.receivedAt).toLocaleString()}</span>
                  </div>
                  <div className="text-xs font-mono opacity-70 whitespace-pre-wrap break-all">
                    {sms.body}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recent matches */}
          {tab === 'recent' && (
            <div className="space-y-2">
              {recent.length === 0 && (
                <div className="text-center py-8 opacity-60">No recent SMS</div>
              )}
              {recent.map((sms) => (
                <div
                  key={sms.id}
                  className="p-3 rounded-xl text-sm"
                  style={{ backgroundColor: 'var(--card-bg)' }}
                >
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-xs">{sms.sender}</span>
                      {sms.parsed ? (
                        <span className="px-2 py-0.5 rounded-full text-xs bg-green-500/20 text-green-400">Matched</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-xs bg-red-500/20 text-red-400">Unmatched</span>
                      )}
                    </div>
                    <span className="text-xs opacity-40">{new Date(sms.receivedAt).toLocaleString()}</span>
                  </div>
                  <div className="text-xs font-mono opacity-70 whitespace-pre-wrap break-all line-clamp-3">
                    {sms.body}
                  </div>
                  {sms.parsedAmount && (
                    <div className="text-xs mt-1 opacity-60">Amount: {sms.parsedAmount}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Manual match */}
          {tab === 'manual' && (
            <div className="space-y-4">
              <div>
                <div className="text-xs opacity-50 mb-2">Select Unmatched SMS</div>
                <div className="space-y-1 max-h-60 overflow-y-auto">
                  {unparsed.map((sms) => (
                    <button
                      key={sms.id}
                      onClick={() => setManualSelectedSms(sms)}
                      className={`w-full p-2 rounded-lg text-left text-xs font-mono ${
                        manualSelectedSms?.id === sms.id ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-800/50 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <span className="font-medium">{sms.sender}</span>: {sms.body.slice(0, 100)}...
                    </button>
                  ))}
                  {unparsed.length === 0 && (
                    <div className="text-center py-4 opacity-60">No unparsed SMS available</div>
                  )}
                </div>
              </div>

              {manualSelectedSms && (
                <div className="space-y-2">
                  <div className="text-xs opacity-50">Deposit ID to link</div>
                  <input
                    type="text"
                    placeholder="Enter deposit request ID..."
                    value={manualDepositId}
                    onChange={(e) => setManualDepositId(e.target.value)}
                    className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
                  />
                  <button
                    onClick={handleManualMatch}
                    disabled={!manualDepositId.trim() || matchLoading}
                    className="w-full p-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-40"
                  >
                    {matchLoading ? 'Matching...' : 'Match SMS to Deposit'}
                  </button>
                  {matchResult && (
                    <p className={`text-sm ${matchResult.includes('success') ? 'text-green-400' : 'text-red-400'}`}>
                      {matchResult}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
