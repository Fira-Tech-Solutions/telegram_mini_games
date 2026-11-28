import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getLimits,
  initiateDeposit,
  confirmDeposit,
  parseSmsPreview,
  getDepositStatus,
  requestWithdrawal,
  uploadScreenshot,
  type UserProfile,
} from '../api/client';

interface Props {
  user: UserProfile | null;
  onRefresh: () => void;
}

interface Limits {
  min_deposit: number;
  max_deposit: number;
  min_withdraw: number;
  max_withdraw: number;
  daily_withdraw_limit: number;
}

type PaymentMethod = 'cbe' | 'cbe_birr' | 'telebirr' | null;
type DepositStep = 1 | 2 | 3 | 4;
type WithdrawStep = 1 | 2 | 3;

interface ParsedSms {
  amount: number | null;
  txnId: string | null;
  recipient: string | null;
  sender: string | null;
  timestamp: Date | null;
}

const PAYMENT_METHODS = [
  { id: 'cbe' as const, name: 'CBE', logo: '/bank_logo/cbe.png' },
  { id: 'cbe_birr' as const, name: 'CBE Birr', logo: '/bank_logo/cbe_birr.jpeg' },
  { id: 'telebirr' as const, name: 'Telebirr', logo: '/bank_logo/tellebirr.jpg' },
];

const PAYMENT_INFO: Record<string, { number: string; holder: string; instructions: string }> = {
  cbe: {
    number: '1000280112047',
    holder: 'Samuel Girma',
    instructions: 'Transfer to the CBE account above, then upload a screenshot of the confirmation.',
  },
  cbe_birr: {
    number: '0951749796',
    holder: 'Samuel Girma',
    instructions: 'Send via CBE Birr to the number above, then paste the confirmation SMS you receive.',
  },
  telebirr: {
    number: '0952052542',
    holder: 'Samuel Girma',
    instructions: 'Send via Telebirr to the number above, then paste the confirmation SMS you receive.',
  },
};

export default function WalletScreen({ user, onRefresh }: Props) {
  const [limits, setLimits] = useState<Limits | null>(null);
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdraw'>('deposit');

  // Balance spoiler
  const [balanceHidden, setBalanceHidden] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Deposit state
  const [depositStep, setDepositStep] = useState<DepositStep>(1);
  const [depositMethod, setDepositMethod] = useState<PaymentMethod>(null);
  const [, setDepositRequestId] = useState<string | null>(null);

  // Proof state
  const [smsText, setSmsText] = useState('');
  const [cbeAmount, setCbeAmount] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [parsedSms, setParsedSms] = useState<ParsedSms | null>(null);
  const [parsing, setParsing] = useState(false);

  // Verification state
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ status: string; message: string } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Withdraw state
  const [withdrawStep, setWithdrawStep] = useState<WithdrawStep>(1);
  const [withdrawMethod, setWithdrawMethod] = useState<PaymentMethod>(null);
  const [withdrawAccountName, setWithdrawAccountName] = useState('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');

  // Common
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showBalance = useCallback(() => {
    setBalanceHidden(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setBalanceHidden(true), 30000);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    getLimits()
      .then((limitsData) => setLimits(limitsData))
      .catch(() => {});
  }, []);

  const compressScreenshot = (file: File): Promise<File> =>
    new Promise((resolve) => {
      if (file.size <= 250 * 1024) {
        resolve(file);
        return;
      }
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'screenshot';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.82,
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const optimized = await compressScreenshot(file);
      setScreenshotFile(optimized);
      const reader = new FileReader();
      reader.onload = (ev) => setScreenshotPreview(ev.target?.result as string);
      reader.readAsDataURL(optimized);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const resetDeposit = () => {
    setDepositStep(1);
    setDepositMethod(null);
    setDepositRequestId(null);
    setSmsText('');
    setCbeAmount('');
    setScreenshotFile(null);
    setScreenshotPreview(null);
    setParsedSms(null);
    setVerifying(false);
    setVerifyResult(null);
    if (pollRef.current) clearInterval(pollRef.current);
  };

  const resetWithdraw = () => {
    setWithdrawStep(1);
    setWithdrawMethod(null);
    setWithdrawAccountName('');
    setWithdrawAccountNumber('');
    setWithdrawAmount('');
  };

  // Step 1→2: User selects payment method
  const handleSelectMethod = (method: PaymentMethod) => {
    setDepositMethod(method);
    setDepositStep(2);
  };

  // Step 2→3: User clicks "I've Made Payment"
  const handleMadePayment = () => {
    setDepositStep(3);
  };

  // Step 3: Parse SMS preview
  const handleParseSms = async () => {
    if (!smsText.trim()) return;
    setParsing(true);
    setMessage(null);
    try {
      const parsed = await parseSmsPreview(smsText);
      setParsedSms(parsed);
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to parse SMS' });
    } finally {
      setParsing(false);
    }
  };

  // Step 3→4: Submit deposit
  const handleConfirmDeposit = async () => {
    if (!depositMethod) return;

    setSubmitting(true);
    setMessage(null);

    try {
      // Step A: Create deposit request
      let amount = 0;
      if (parsedSms?.amount) {
        amount = parsedSms.amount;
      } else if (depositMethod === 'cbe') {
        const parsedCbe = parseFloat(cbeAmount);
        if (!isNaN(parsedCbe) && parsedCbe > 0) {
          amount = parsedCbe;
        } else if (limits) {
          amount = limits.min_deposit;
        }
      }

      if (!amount || amount <= 0) {
        setMessage({ type: 'error', text: 'Could not determine amount. Please check your SMS.' });
        setSubmitting(false);
        return;
      }

      const initResult = await initiateDeposit(amount, depositMethod);
      setDepositRequestId(initResult.depositRequestId);

      // Step B: Submit proof
      let proofType: 'sms_text' | 'screenshot';
      let proofContent: string | undefined;
      let proofFileUrl: string | undefined;

      if (depositMethod === 'cbe') {
        // CBE: screenshot
        proofType = 'screenshot';
        if (screenshotFile) {
          const uploadResult = await uploadScreenshot(screenshotFile);
          proofFileUrl = uploadResult.url;
        }
      } else {
        // Telebirr / CBE Birr: SMS text
        proofType = 'sms_text';
        proofContent = smsText;
      }

      const confirmResult = await confirmDeposit(
        initResult.depositRequestId,
        proofType,
        proofContent,
        proofFileUrl,
      );

      setDepositStep(4);

      if (confirmResult.status === 'manual_review') {
        // CBE screenshot → manual review
        setVerifyResult({ status: 'manual_review', message: confirmResult.message });
      } else {
        // SMS → start polling
        setVerifying(true);
        startPolling(initResult.depositRequestId);
      }
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to submit deposit' });
    } finally {
      setSubmitting(false);
    }
  };

  // Poll deposit status
  const startPolling = (depositId: string) => {
    let attempts = 0;
    const maxAttempts = 100; // 5 min at 3s intervals

    pollRef.current = setInterval(async () => {
      attempts++;
      if (attempts > maxAttempts) {
        if (pollRef.current) clearInterval(pollRef.current);
        setVerifying(false);
        setVerifyResult({ status: 'timeout', message: 'Taking longer than expected. You will be notified when your deposit is verified.' });
        return;
      }

      try {
        const status = await getDepositStatus(depositId);
        if (status.status === 'confirmed') {
          if (pollRef.current) clearInterval(pollRef.current);
          setVerifying(false);
          setVerifyResult({ status: 'confirmed', message: 'Deposit verified and credited to your wallet!' });
          onRefresh();
        } else if (status.status === 'expired') {
          if (pollRef.current) clearInterval(pollRef.current);
          setVerifying(false);
          setVerifyResult({ status: 'expired', message: 'Deposit request expired. Please try again.' });
        } else if (status.status === 'manual_review') {
          if (pollRef.current) clearInterval(pollRef.current);
          setVerifying(false);
          setVerifyResult({ status: 'manual_review', message: 'Your deposit is being reviewed by admin.' });
        }
        // else: still pending_match, keep polling
      } catch {
        // Ignore errors during polling, keep trying
      }
    }, 3000);
  };

  const handleWithdrawSubmit = async () => {
    const amount = parseFloat(withdrawAmount);
    if (!limits || !withdrawMethod || isNaN(amount) || !withdrawAccountName.trim() || !withdrawAccountNumber.trim()) return;

    if (amount < limits.min_withdraw || amount > limits.max_withdraw) {
      setMessage({ type: 'error', text: `Amount must be between ${limits.min_withdraw} and ${limits.max_withdraw}` });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      const result = await requestWithdrawal(
        amount,
        withdrawMethod,
        withdrawAccountName.trim(),
        withdrawAccountNumber.trim(),
      );
      setMessage({ type: 'success', text: result.message });
      resetWithdraw();
      onRefresh();
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Withdrawal failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const depositMethodInfo = depositMethod ? PAYMENT_INFO[depositMethod] : null;
  const withdrawMethodInfo = withdrawMethod ? PAYMENT_INFO[withdrawMethod] : null;
  const isCbe = depositMethod === 'cbe';

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Wallet</h1>

      {/* Balance */}
      <div className="mb-6 p-4 rounded-xl" style={{ backgroundColor: 'var(--card-bg)' }}>
        <div className="flex justify-between items-center mb-1">
          <p className="text-sm opacity-60">Balance</p>
          <button onClick={showBalance} className="text-xs px-2 py-1 rounded" style={{ backgroundColor: 'var(--bg-color)' }}>
            {balanceHidden ? 'Show' : 'Hide'}
          </button>
        </div>
        <p className="text-3xl font-bold">
          {balanceHidden ? '••••••' : `$${user ? parseFloat(user.balance).toFixed(2) : '0.00'}`}
        </p>
        {!balanceHidden && <p className="text-xs opacity-40 mt-1">Auto-hides in 30s</p>}
      </div>

      {/* Tabs */}
      <div className="flex mb-4 rounded-lg overflow-hidden" style={{ backgroundColor: 'var(--card-bg)' }}>
        <button
          className={`flex-1 py-2 text-sm font-medium ${activeTab === 'deposit' ? 'bg-blue-500 text-white' : ''}`}
          onClick={() => { setActiveTab('deposit'); setMessage(null); resetDeposit(); resetWithdraw(); }}
        >
          Deposit
        </button>
        <button
          className={`flex-1 py-2 text-sm font-medium ${activeTab === 'withdraw' ? 'bg-blue-500 text-white' : ''}`}
          onClick={() => { setActiveTab('withdraw'); setMessage(null); resetDeposit(); resetWithdraw(); }}
        >
          Withdraw
        </button>
      </div>

      {/* Message */}
      {message && (
        <div className={`mb-4 p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {message.text}
        </div>
      )}

      {/* ==================== DEPOSIT FLOW ==================== */}
      {activeTab === 'deposit' && (
        <div>
          {/* Step indicator */}
          <div className="flex items-center justify-center mb-6 gap-2">
            {[1, 2, 3, 4].map((s) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${depositStep >= s ? 'bg-blue-500 text-white' : 'bg-gray-300 text-gray-600'}`}>
                  {s}
                </div>
                {s < 4 && <div className={`w-8 h-0.5 ${depositStep > s ? 'bg-blue-500' : 'bg-gray-300'}`} />}
              </div>
            ))}
          </div>

          {/* Step 1: Choose payment method */}
          {depositStep === 1 && (
            <div>
              <h2 className="text-lg font-semibold mb-4">Select Payment Method</h2>
              <div className="grid grid-cols-3 gap-3">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method.id}
                    onClick={() => handleSelectMethod(method.id)}
                    className="p-3 rounded-xl flex items-center justify-center border transition-all hover:border-blue-500"
                    style={{ backgroundColor: 'var(--card-bg)' }}
                  >
                    <img src={method.logo} alt={method.name} className="w-12 h-12 object-contain" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Payment instructions */}
          {depositStep === 2 && depositMethod && depositMethodInfo && (
            <div>
              <h2 className="text-lg font-semibold mb-4">Payment Instructions</h2>

              {/* Receiving account */}
              <div className="p-4 rounded-xl mb-4" style={{ backgroundColor: 'var(--card-bg)' }}>
                <p className="text-sm opacity-60 mb-2">Send payment to:</p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xl font-bold">{depositMethodInfo.number}</p>
                    <p className="text-xs opacity-60">{depositMethodInfo.holder}</p>
                  </div>
                  <button onClick={() => copyToClipboard(depositMethodInfo.number)} className={`px-3 py-1 rounded text-white text-xs font-medium transition-colors ${copied ? 'bg-green-500' : 'bg-blue-500'}`}>
                    {copied ? '✓' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Instructions */}
              <div className="p-3 rounded-xl bg-blue-50 text-blue-800 text-sm mb-4">
                {depositMethodInfo.instructions}
              </div>

              {isCbe && (
                <div className="p-3 rounded-xl bg-yellow-50 text-yellow-800 text-sm mb-4">
                  CBE deposits require a screenshot as proof. SMS text is not accepted for CBE.
                </div>
              )}

              <div className="flex gap-2">
                <button onClick={() => { resetDeposit(); setDepositStep(1); }} className="flex-1 py-3 rounded-lg border text-sm font-medium">
                  Back
                </button>
                <button onClick={handleMadePayment} className="flex-1 py-3 rounded-lg bg-blue-500 text-white text-sm font-medium">
                  I've Made Payment
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Submit proof */}
          {depositStep === 3 && depositMethod && depositMethodInfo && (
            <div>
              <h2 className="text-lg font-semibold mb-4">Submit Payment Proof</h2>

              {!isCbe ? (
                // Telebirr / CBE Birr: SMS text paste
                <div className="mb-4">
                  <label className="block text-sm mb-2 opacity-60">Paste your confirmation SMS</label>
                  <textarea
                    value={smsText}
                    onChange={(e) => { setSmsText(e.target.value); setParsedSms(null); }}
                    placeholder="Paste the SMS you received after sending money..."
                    rows={5}
                    className="w-full p-3 rounded-lg border resize-none text-sm"
                    style={{ backgroundColor: 'var(--card-bg)' }}
                  />
                  {smsText && !parsedSms && (
                    <button
                      onClick={handleParseSms}
                      disabled={parsing}
                      className="w-full mt-2 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-50"
                    >
                      {parsing ? 'Parsing...' : 'Parse SMS'}
                    </button>
                  )}
                </div>
              ) : (
                // CBE: amount + screenshot upload
                <div className="mb-4 space-y-3">
                  <div>
                    <label className="block text-sm mb-1 opacity-60">Deposited Amount (ETB)</label>
                    <input
                      type="number"
                      min={limits?.min_deposit || 10}
                      max={limits?.max_deposit || 10000}
                      value={cbeAmount}
                      onChange={(e) => setCbeAmount(e.target.value)}
                      placeholder={`Enter amount (${limits?.min_deposit || 10} - ${limits?.max_deposit || 10000})`}
                      className="w-full p-3 rounded-lg border text-sm"
                      style={{ backgroundColor: 'var(--card-bg)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-2 opacity-60">Upload screenshot</label>
                    <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept="image/*" className="hidden" />
                    <button onClick={() => fileInputRef.current?.click()} className="w-full p-3 rounded-lg border border-dashed text-sm" style={{ borderColor: 'var(--accent)' }}>
                      {screenshotFile ? screenshotFile.name : 'Tap to select screenshot'}
                    </button>
                    {screenshotPreview && <img src={screenshotPreview} alt="Preview" className="mt-2 rounded-lg max-h-40 object-contain" />}
                  </div>
                </div>
              )}

              {/* Parsed SMS preview */}
              {parsedSms && (
                <div className="p-4 rounded-xl mb-4 bg-green-50 border border-green-200">
                  <p className="text-sm font-medium text-green-800 mb-2">Parsed SMS Data</p>
                  <div className="space-y-1 text-sm">
                    {parsedSms.amount && (
                      <div className="flex justify-between">
                        <span className="text-green-700">Amount:</span>
                        <span className="font-bold">ETB {parsedSms.amount}</span>
                      </div>
                    )}
                    {parsedSms.txnId && (
                      <div className="flex justify-between">
                        <span className="text-green-700">Transaction ID:</span>
                        <span className="font-bold font-mono">{parsedSms.txnId}</span>
                      </div>
                    )}
                    {parsedSms.sender && (
                      <div className="flex justify-between">
                        <span className="text-green-700">From:</span>
                        <span className="font-bold">{parsedSms.sender}</span>
                      </div>
                    )}
                    {parsedSms.recipient && (
                      <div className="flex justify-between">
                        <span className="text-green-700">To:</span>
                        <span className="font-bold">{parsedSms.recipient}</span>
                      </div>
                    )}
                    {parsedSms.timestamp && (
                      <div className="flex justify-between">
                        <span className="text-green-700">Time:</span>
                        <span className="font-bold">{new Date(parsedSms.timestamp).toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <button onClick={() => setDepositStep(2)} className="flex-1 py-3 rounded-lg border text-sm font-medium">Back</button>
                <button
                  onClick={handleConfirmDeposit}
                  disabled={submitting || (!isCbe && !parsedSms) || (isCbe && !screenshotFile)}
                  className="flex-1 py-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Confirm & Submit'}
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Verifying / Result */}
          {depositStep === 4 && (
            <div className="text-center py-8">
              {verifying && (
                <>
                  <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                  <h2 className="text-lg font-semibold mb-2">Verifying Your Deposit</h2>
                  <p className="text-sm opacity-60">Waiting for bank confirmation. This may take a few minutes...</p>
                </>
              )}

              {verifyResult?.status === 'confirmed' && (
                <>
                  <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-semibold mb-2 text-green-600">Deposit Verified!</h2>
                  <p className="text-sm opacity-60 mb-4">{verifyResult.message}</p>
                  <button onClick={resetDeposit} className="px-6 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium">
                    Done
                  </button>
                </>
              )}

              {verifyResult?.status === 'manual_review' && (
                <>
                  <div className="w-16 h-16 bg-yellow-500 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-semibold mb-2 text-yellow-600">Under Review</h2>
                  <p className="text-sm opacity-60 mb-4">{verifyResult.message}</p>
                  <button onClick={resetDeposit} className="px-6 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium">
                    Done
                  </button>
                </>
              )}

              {verifyResult?.status === 'expired' && (
                <>
                  <div className="w-16 h-16 bg-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-semibold mb-2 text-red-600">Expired</h2>
                  <p className="text-sm opacity-60 mb-4">{verifyResult.message}</p>
                  <button onClick={resetDeposit} className="px-6 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium">
                    Try Again
                  </button>
                </>
              )}

              {verifyResult?.status === 'timeout' && (
                <>
                  <div className="w-16 h-16 bg-yellow-500 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-semibold mb-2 text-yellow-600">Still Processing</h2>
                  <p className="text-sm opacity-60 mb-4">{verifyResult.message}</p>
                  <button onClick={resetDeposit} className="px-6 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium">
                    Done
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== WITHDRAW FLOW ==================== */}
      {activeTab === 'withdraw' && (
        <div>
          {/* Step indicator */}
          <div className="flex items-center justify-center mb-6 gap-2">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${withdrawStep >= s ? 'bg-blue-500 text-white' : 'bg-gray-300 text-gray-600'}`}>
                  {s}
                </div>
                {s < 3 && <div className={`w-8 h-0.5 ${withdrawStep > s ? 'bg-blue-500' : 'bg-gray-300'}`} />}
              </div>
            ))}
          </div>

          {/* Step 1: Choose withdrawal method */}
          {withdrawStep === 1 && (
            <div>
              <h2 className="text-lg font-semibold mb-4">Select Withdrawal Method</h2>
              <div className="grid grid-cols-3 gap-3">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method.id}
                    onClick={() => { setWithdrawMethod(method.id); setWithdrawStep(2); }}
                    className="p-3 rounded-xl flex items-center justify-center border transition-all hover:border-blue-500"
                    style={{ backgroundColor: 'var(--card-bg)' }}
                  >
                    <img src={method.logo} alt={method.name} className="w-12 h-12 object-contain" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Account details and amount */}
          {withdrawStep === 2 && withdrawMethod && limits && (
            <div>
              <h2 className="text-lg font-semibold mb-4">Withdrawal Details</h2>

              <div className="mb-4">
                <label className="block text-sm mb-1 opacity-60">Account Holder Name</label>
                <input
                  type="text"
                  value={withdrawAccountName}
                  onChange={(e) => setWithdrawAccountName(e.target.value)}
                  placeholder="Enter account holder name"
                  className="w-full p-3 rounded-lg border"
                  style={{ backgroundColor: 'var(--card-bg)' }}
                />
              </div>

              <div className="mb-4">
                <label className="block text-sm mb-1 opacity-60">Account Number / Contact</label>
                <input
                  type="text"
                  value={withdrawAccountNumber}
                  onChange={(e) => setWithdrawAccountNumber(e.target.value)}
                  placeholder="Enter account number or phone number"
                  className="w-full p-3 rounded-lg border"
                  style={{ backgroundColor: 'var(--card-bg)' }}
                />
              </div>

              <div className="mb-4">
                <label className="block text-sm mb-1 opacity-60">Amount</label>
                <input
                  type="number"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={`${limits.min_withdraw} - ${limits.max_withdraw}`}
                  className="w-full p-3 rounded-lg border"
                  style={{ backgroundColor: 'var(--card-bg)' }}
                />
                <p className="text-xs opacity-60 mt-1">Min: ${limits.min_withdraw} | Max: ${limits.max_withdraw}</p>
              </div>

              <div className="flex gap-2">
                <button onClick={() => setWithdrawStep(1)} className="flex-1 py-3 rounded-lg border text-sm font-medium">Back</button>
                <button
                  onClick={() => setWithdrawStep(3)}
                  disabled={!withdrawAccountName.trim() || !withdrawAccountNumber.trim() || !withdrawAmount}
                  className="flex-1 py-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Confirm and submit */}
          {withdrawStep === 3 && withdrawMethod && withdrawMethodInfo && withdrawAmount && (
            <div>
              <h2 className="text-lg font-semibold mb-4">Confirm Withdrawal</h2>

              <div className="p-4 rounded-xl mb-4 space-y-3" style={{ backgroundColor: 'var(--card-bg)' }}>
                <div className="flex justify-between">
                  <span className="text-sm opacity-60">Method</span>
                  <span className="text-sm font-medium">{PAYMENT_METHODS.find(m => m.id === withdrawMethod)?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm opacity-60">Account Name</span>
                  <span className="text-sm font-medium">{withdrawAccountName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm opacity-60">Account Number</span>
                  <span className="text-sm font-medium">{withdrawAccountNumber}</span>
                </div>
                <div className="border-t pt-3 flex justify-between">
                  <span className="text-sm opacity-60">Amount</span>
                  <span className="text-lg font-bold">${parseFloat(withdrawAmount).toFixed(2)}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-yellow-50 text-yellow-800 text-sm mb-4">
                Your withdrawal will be reviewed and processed within 24 hours.
              </div>

              <div className="flex gap-2">
                <button onClick={() => setWithdrawStep(2)} className="flex-1 py-3 rounded-lg border text-sm font-medium">Back</button>
                <button
                  onClick={handleWithdrawSubmit}
                  disabled={submitting}
                  className="flex-1 py-3 rounded-lg bg-blue-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Confirm & Submit'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
