const configuredApiUrl = import.meta.env.VITE_API_URL || '';
const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

// Use relative URLs when accessed over a tunnel/remote host while VITE_API_URL points to localhost.
export const API_URL =
  !isLocalHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configuredApiUrl)
    ? ''
    : configuredApiUrl;

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken() {
  return authToken;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed: ${res.status}`);
  }

  return res.json();
}

// Auth
export async function authTelegram(initData: string) {
  return request<{ accessToken: string; isAdmin: boolean; user: UserProfile }>(
    '/auth/telegram',
    {
      method: 'POST',
      body: JSON.stringify({ initData }),
    },
  );
}

// User
export async function getProfile() {
  return request<UserProfile>('/users/me');
}

// Wallet
export async function getBalance() {
  return request<{ balance: string }>('/wallet/balance');
}

export async function getTransactions(page = 1, limit = 20) {
  return request<{
    transactions: Transaction[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>(`/wallet/transactions?page=${page}&limit=${limit}`);
}

// Games
export async function getGames() {
  return request<Game[]>('/games');
}

// Config
export async function getLimits() {
  return request<{
    min_deposit: number;
    max_deposit: number;
    min_withdraw: number;
    max_withdraw: number;
    daily_withdraw_limit: number;
  }>('/config/limits');
}

// Deposits/Withdrawals
export async function requestDeposit(
  amount: number,
  paymentMethod: string,
  paymentRef: string,
  proofType: string,
  proofContent?: string,
  proofFileUrl?: string,
) {
  return request<{
    referenceId: string;
    amount: string;
    paymentMethod: string;
    paymentRef: string;
    proofType: string;
    status: string;
    message: string;
  }>('/deposits/request', {
    method: 'POST',
    body: JSON.stringify({ amount, paymentMethod, paymentRef, proofType, proofContent, proofFileUrl }),
  });
}

export async function uploadScreenshot(file: File) {
  const formData = new FormData();
  formData.append('file', file);

  const headers: Record<string, string> = {};
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_URL}/api/uploads/screenshot`, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Upload failed: ${res.status}`);
  }

  return res.json() as Promise<{ url: string; filename: string; originalName: string; size: number }>;
}

export async function requestWithdrawal(
  amount: number,
  paymentMethod?: string,
  accountName?: string,
  accountNumber?: string,
) {
  return request<{
    referenceId: string;
    amount: string;
    status: string;
    message: string;
  }>('/withdrawals/request', {
    method: 'POST',
    body: JSON.stringify({ amount, paymentMethod, accountName, accountNumber }),
  });
}

// SMS-based deposit flow
export async function initiateDeposit(amount: number, paymentMethod: string) {
  return request<{
    depositRequestId: string;
    amount: string;
    paymentMethod: string;
    receivingAccount: { number: string; name: string; holder: string } | null;
    expiresAt: string;
  }>('/deposits/initiate', {
    method: 'POST',
    body: JSON.stringify({ amount, paymentMethod }),
  });
}

export async function parseSmsPreview(smsText: string) {
  return request<{
    amount: number | null;
    txnId: string | null;
    recipient: string | null;
    sender: string | null;
    timestamp: Date | null;
  }>('/deposits/parse-sms', {
    method: 'POST',
    body: JSON.stringify({ smsText }),
  });
}

export async function getDepositStatus(depositRequestId: string) {
  return request<{
    status: string;
    matchScore: number | null;
    matchedAt: string | null;
  }>(`/deposits/${depositRequestId}/status`);
}

export async function confirmDeposit(
  depositRequestId: string,
  proofType: 'sms_text' | 'screenshot',
  proofContent?: string,
  proofFileUrl?: string,
) {
  return request<{
    depositRequestId: string;
    status: string;
    message: string;
    parsed?: {
      amount: number | null;
      txnId: string | null;
      recipient: string | null;
      sender: string | null;
      timestamp: Date | null;
    };
  }>(`/deposits/${depositRequestId}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ proofType, proofContent, proofFileUrl }),
  });
}

// ============================================
// ADMIN API (new module — built section by section)
// ============================================

let adminToken: string | null = null;

export function setAdminToken(token: string | null) {
  adminToken = token;
}

export function getAdminToken() {
  return adminToken;
}

export async function adminRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (adminToken) {
    headers['Authorization'] = `Bearer ${adminToken}`;
  } else if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function adminLogin(username: string, password: string) {
  return adminRequest<{ accessToken: string; admin: { id: string; username: string; role: string } }>(
    '/auth/admin',
    { method: 'POST', body: JSON.stringify({ username, password }) },
  );
}

export async function adminVerifyPin(pin: string) {
  return adminRequest<{ valid: boolean }>('/admin/auth/verify-pin', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function adminSetPin(pin: string) {
  return adminRequest<{ success: boolean }>('/admin/auth/set-pin', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function adminLogout() {
  adminToken = null;
  localStorage.removeItem('admin_token');
}

// Section 1: Overview
export async function getAdminOverview() {
  return adminRequest<AdminOverview>('/admin/overview');
}

// Section 2: Transactions pending review
export async function getPendingTransactions(type?: string, status?: string, page = 1, limit = 20) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (type) params.set('type', type);
  if (status) params.set('status', status);
  return adminRequest<PaginatedResult<PendingTransaction>>(`/admin/transactions/pending?${params}`);
}

export async function getTransactionDetail(id: string) {
  return adminRequest<TransactionDetail>(`/admin/transactions/${id}`);
}

export async function approveTransaction(id: string, pin: string) {
  return adminRequest<{ success: boolean }>(`/admin/transactions/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function rejectTransaction(id: string, reason: string, pin: string) {
  return adminRequest<{ success: boolean }>(`/admin/transactions/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason, pin }),
  });
}

// Section 3: Users
export async function searchUsers(query: string, page = 1, limit = 20) {
  const params = new URLSearchParams({ search: query, page: String(page), limit: String(limit) });
  return adminRequest<PaginatedResult<AdminUserListItem>>(`/admin/users?${params}`);
}

export async function getAdminUserDetail(id: string) {
  return adminRequest<AdminUserDetail>(`/admin/users/${id}`);
}

export async function freezeUser(id: string, reason: string, pin: string) {
  return adminRequest<{ success: boolean }>(`/admin/users/${id}/freeze`, {
    method: 'POST',
    body: JSON.stringify({ reason, pin }),
  });
}

export async function unfreezeUser(id: string, pin: string) {
  return adminRequest<{ success: boolean }>(`/admin/users/${id}/unfreeze`, {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function banUser(id: string, reason: string, pin: string) {
  return adminRequest<{ success: boolean }>(`/admin/users/${id}/ban`, {
    method: 'POST',
    body: JSON.stringify({ reason, pin }),
  });
}

// Section 4: Ledger
export async function getLedger(filters: { userId?: string; type?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number }) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, String(v)); });
  return adminRequest<PaginatedResult<LedgerEntry>>(`/admin/ledger?${params}`);
}

export async function adjustBalance(userId: string, amount: number, reason: string, pin: string) {
  return adminRequest<{ success: boolean; newBalance: string }>('/admin/ledger/adjust', {
    method: 'POST',
    body: JSON.stringify({ userId, amount, reason, pin }),
  });
}

export async function getReconciliation() {
  return adminRequest<Reconciliation>('/admin/ledger/reconciliation');
}

// Section 5: Games
export async function getAdminGames() {
  return adminRequest<AdminGame[]>('/admin/games');
}

export async function updateGame(id: string, data: { status?: string; displayName?: string; sortOrder?: number; iconUrl?: string }) {
  return adminRequest<{ success: boolean }>(`/admin/games/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

// Section 6: SMS Gateway
export async function getSmsStatus() {
  return adminRequest<SmsGatewayStatus>('/admin/sms/status');
}

export async function getSmsUnparsed(limit = 50) {
  return adminRequest<RawSmsLog[]>(`/admin/sms/unparsed?limit=${limit}`);
}

export async function getSmsLog(matched?: boolean, limit = 50) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (matched !== undefined) params.set('matched', String(matched));
  return adminRequest<RawSmsLog[]>(`/admin/sms/log?${params}`);
}

export async function manualMatchSms(smsId: string, depositId: string) {
  return adminRequest<{ success: boolean }>(`/admin/sms/${smsId}/match/${depositId}`, { method: 'POST' });
}

// Section 7: Audit Log
export async function getAuditLog(filters: { adminId?: string; action?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number }) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, String(v)); });
  return adminRequest<PaginatedResult<AuditLogEntry>>(`/admin/audit-log?${params}`);
}

// Section 8: Config
export async function getAdminConfig() {
  return adminRequest<PlatformConfig>('/admin/config');
}

export async function updateAdminConfig(data: Record<string, any>, pin: string) {
  return adminRequest<{ success: boolean }>('/admin/config', {
    method: 'PATCH',
    body: JSON.stringify({ ...data, pin }),
  });
}

// ============================================
// TYPES
// ============================================

export interface UserProfile {
  id: string;
  telegramId: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  photoUrl?: string;
  balance: string;
}

export interface Transaction {
  id: string;
  type: string;
  amount: string;
  balanceAfter: string;
  status: string;
  reason?: string;
  referenceId: string;
  createdAt: string;
}

export interface Game {
  id: string;
  slug: string;
  displayName: string;
  description?: string;
  status: string;
  type: string;
  iconUrl?: string;
  sortOrder: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminOverview {
  totalBalance: string;
  activeUsers24h: number;
  todayDeposits: { count: number; totalAmount: string };
  todayWithdrawals: { count: number; totalAmount: string };
  pendingReviewCounts: { deposits: number; withdrawals: number; unparsedSms: number };
  smsGatewayStatus: { online: boolean; lastPingAt: string | null };
}

export interface PendingTransaction {
  id: string;
  userId: string;
  type: string;
  amount: string;
  balanceAfter: string;
  status: string;
  reason: string | null;
  referenceId: string;
  gameId: string | null;
  paymentMethod: string | null;
  paymentRef: string | null;
  proofType: string | null;
  proofContent: string | null;
  proofFileUrl: string | null;
  adminNote: string | null;
  createdAt: string;
  user: {
    id: string;
    username: string | null;
    firstName: string | null;
    telegramId?: string;
  };
}

export interface TransactionDetail extends PendingTransaction {
  depositRequest?: DepositRequest | null;
  matchedSms?: RawSmsLog | null;
  walletTxBefore?: { balanceAfter: string } | null;
}

export interface DepositRequest {
  id: string;
  userId: string;
  paymentMethod: string;
  claimedAmount: string;
  depositReference: string;
  status: string;
  expiresAt: string;
  userSmsText: string | null;
  userParsedAmount: string | null;
  userParsedTxnId: string | null;
  userParsedRecipient: string | null;
  userParsedTime: string | null;
  proofFileUrl: string | null;
  matchedSmsId: string | null;
  matchConfidence: string | null;
  matchScore: number | null;
  bankParsedAmount: string | null;
  bankParsedTxnId: string | null;
  bankParsedSender: string | null;
  bankParsedTime: string | null;
  providerTxnId: string | null;
  matchedAt: string | null;
  manualReviewNote: string | null;
  createdAt: string;
  user: {
    id: string;
    username: string | null;
    firstName: string | null;
  };
  matchedSms?: RawSmsLog | null;
}

export interface RawSmsLog {
  id: string;
  sender: string;
  body: string;
  receivedAt: string;
  deviceId: string | null;
  parsed: boolean;
  parserUsed: string | null;
  parsedAmount: string | null;
  parsedTxnId: string | null;
  parsedSender: string | null;
  parsedTimestamp: string | null;
  createdAt: string;
  depositRequests?: DepositRequest[];
}

export interface AdminUserListItem {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string | null;
  photoUrl?: string | null;
  balance: string;
  status: string;
  transactionCount: number;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUserListItem {
  lastName: string | null;
  photoUrl: string | null;
  recentTransactions: Transaction[];
}

export interface LedgerEntry {
  id: string;
  userId: string;
  type: string;
  amount: string;
  balanceAfter: string;
  status: string;
  reason: string | null;
  referenceId: string;
  createdAt: string;
  user: { id: string; username: string | null; firstName: string | null };
}

export interface Reconciliation {
  totalBalance: string;
  totalDeposits: string;
  totalWithdrawals: string;
  totalAdjustments: string;
  expectedBalance: string;
  discrepancy: string;
  isBalanced: boolean;
}

export interface AdminGame {
  id: string;
  slug: string;
  displayName: string;
  description?: string;
  status: string;
  type: string;
  sortOrder: number;
  iconUrl: string | null;
  stats24h: { betCount: number; betAmount: string; winCount: number; winAmount: string };
  stats7d: { betCount: number; betAmount: string; winCount: number; winAmount: string };
  createdAt: string;
  updatedAt: string;
}

export interface SmsGatewayStatus {
  online: boolean;
  lastPingAt: string | null;
  unparsedCount: number;
  totals24h: { total: number; matched: number; unmatched: number };
}

export interface AuditLogEntry {
  id: string;
  adminId: string;
  action: string;
  targetId: string | null;
  reason: string | null;
  metadata: any;
  createdAt: string;
  admin: { username: string } | null;
}

export interface PlatformConfig {
  minDeposit: string;
  maxDeposit: string;
  minWithdraw: string;
  maxWithdraw: string;
  dailyWithdrawLimit: string;
}
