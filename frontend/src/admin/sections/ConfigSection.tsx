import { useState, useEffect } from 'react';
import { getAdminConfig, updateAdminConfig, type PlatformConfig } from '../../api/client';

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
  changes,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  changes: { field: string; old: string; new: string }[];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onCancel}>
      <div className="w-full max-w-sm rounded-xl p-6 space-y-4" style={{ backgroundColor: 'var(--card-bg)' }} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-center">{title}</h3>
        <div className="space-y-2">
          {changes.map((c) => (
            <div key={c.field} className="flex items-center gap-2 text-sm">
              <span className="opacity-50 w-24 text-right">{c.field}</span>
              <span className="text-red-400 line-through">{c.old}</span>
              <span>→</span>
              <span className="text-green-400">{c.new}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className="flex-1 p-3 rounded-lg border border-gray-700 text-sm">Cancel</button>
          <button onClick={onConfirm} className="flex-1 p-3 rounded-lg bg-blue-500 text-white text-sm font-medium">Save Changes</button>
        </div>
      </div>
    </div>
  );
}

export default function ConfigSection() {
  const [config, setConfig] = useState<PlatformConfig | null>(null);
  const [form, setForm] = useState({
    minDeposit: '',
    maxDeposit: '',
    minWithdraw: '',
    maxWithdraw: '',
    dailyWithdrawLimit: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [pinOpen, setPinOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<{ field: string; old: string; new: string }[]>([]);

  useEffect(() => {
    getAdminConfig()
      .then((c) => {
        setConfig(c);
        setForm({
          minDeposit: c.minDeposit,
          maxDeposit: c.maxDeposit,
          minWithdraw: c.minWithdraw,
          maxWithdraw: c.maxWithdraw,
          dailyWithdrawLimit: c.dailyWithdrawLimit,
        });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const buildChanges = () => {
    if (!config) return [];
    const fields: { key: keyof typeof form; label: string }[] = [
      { key: 'minDeposit', label: 'Min Deposit' },
      { key: 'maxDeposit', label: 'Max Deposit' },
      { key: 'minWithdraw', label: 'Min Withdraw' },
      { key: 'maxWithdraw', label: 'Max Withdraw' },
      { key: 'dailyWithdrawLimit', label: 'Daily Limit' },
    ];
    return fields
      .filter((f) => form[f.key] !== config[f.key])
      .map((f) => ({ field: f.label, old: config[f.key], new: form[f.key] }));
  };

  const handleSaveClick = () => {
    const changes = buildChanges();
    if (changes.length === 0) return;
    setPendingChanges(changes);
    setConfirmOpen(true);
  };

  const handleConfirm = () => {
    setConfirmOpen(false);
    setPinOpen(true);
  };

  const handlePinSubmit = async (pin: string) => {
    setSaving(true);
    setError('');
    try {
      const data: Record<string, string> = {};
      if (form.minDeposit !== config?.minDeposit) data.minDeposit = form.minDeposit;
      if (form.maxDeposit !== config?.maxDeposit) data.maxDeposit = form.maxDeposit;
      if (form.minWithdraw !== config?.minWithdraw) data.minWithdraw = form.minWithdraw;
      if (form.maxWithdraw !== config?.maxWithdraw) data.maxWithdraw = form.maxWithdraw;
      if (form.dailyWithdrawLimit !== config?.dailyWithdrawLimit) data.dailyWithdrawLimit = form.dailyWithdrawLimit;
      await updateAdminConfig(data, pin);
      const updated = await getAdminConfig();
      setConfig(updated);
      setForm({
        minDeposit: updated.minDeposit,
        maxDeposit: updated.maxDeposit,
        minWithdraw: updated.minWithdraw,
        maxWithdraw: updated.maxWithdraw,
        dailyWithdrawLimit: updated.dailyWithdrawLimit,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSaving(false);
      setPinOpen(false);
    }
  };

  const fields: { key: keyof typeof form; label: string; placeholder: string }[] = [
    { key: 'minDeposit', label: 'Min Deposit', placeholder: '10' },
    { key: 'maxDeposit', label: 'Max Deposit', placeholder: '10000' },
    { key: 'minWithdraw', label: 'Min Withdraw', placeholder: '100' },
    { key: 'maxWithdraw', label: 'Max Withdraw', placeholder: '50000' },
    { key: 'dailyWithdrawLimit', label: 'Daily Withdraw Limit', placeholder: '100000' },
  ];

  if (loading) return <div className="p-4 opacity-60">Loading config...</div>;
  if (error && !config) return <div className="p-4 text-red-500">{error}</div>;

  const hasChanges = buildChanges().length > 0;

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-bold">Platform Config</h2>

      <div className="p-4 rounded-xl space-y-4" style={{ backgroundColor: 'var(--card-bg)' }}>
        {fields.map((f) => (
          <div key={f.key}>
            <label className="text-xs opacity-50 block mb-1">{f.label}</label>
            <input
              type="number"
              placeholder={f.placeholder}
              value={form[f.key]}
              onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
              className="w-full p-2 rounded-lg bg-gray-800 border border-gray-700 text-sm"
            />
          </div>
        ))}

        {error && <p className="text-red-500 text-xs">{error}</p>}

        <button
          onClick={handleSaveClick}
          disabled={!hasChanges || saving}
          className="w-full p-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onSubmit={handlePinSubmit}
        title="Verify PIN"
      />
      <ConfirmModal
        open={confirmOpen}
        title="Confirm Changes"
        changes={pendingChanges}
        onConfirm={handleConfirm}
        onCancel={() => { setConfirmOpen(false); setPendingChanges([]); }}
      />
    </div>
  );
}
