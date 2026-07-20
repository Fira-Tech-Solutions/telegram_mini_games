import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { adminLogin, setAdminToken, getAdminToken } from '../api/client';
import type { UserProfile } from '../api/client';
import OverviewSection from './sections/OverviewSection';
import TransactionsSection from './sections/TransactionsSection';
import UsersSection from './sections/UsersSection';
import LedgerSection from './sections/LedgerSection';
import GamesSection from './sections/GamesSection';
import SmsSection from './sections/SmsSection';
import AuditLogSection from './sections/AuditLogSection';
import ConfigSection from './sections/ConfigSection';

const SECTIONS = [
  { key: 'overview', label: 'Overview', path: '/admin' },
  { key: 'transactions', label: 'Deposits & Withdrawals', path: '/admin/transactions' },
  { key: 'users', label: 'Users', path: '/admin/users' },
  { key: 'ledger', label: 'Wallet & Ledger', path: '/admin/ledger' },
  { key: 'games', label: 'Games', path: '/admin/games' },
  { key: 'sms', label: 'SMS Gateway', path: '/admin/sms' },
  { key: 'audit', label: 'Audit Log', path: '/admin/audit' },
  { key: 'config', label: 'Config', path: '/admin/config' },
];

interface AdminShellProps {
  user: (UserProfile & { isAdmin?: boolean }) | null;
}

export default function AdminShell({ user }: AdminShellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [showLogin, setShowLogin] = useState(false);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');

  const isAdmin = user?.isAdmin;
  const hasToken = !!getAdminToken();

  useEffect(() => {
    if (!isAdmin && !hasToken) {
      setShowLogin(true);
    }
  }, [isAdmin, hasToken]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const result = await adminLogin(loginForm.username, loginForm.password);
      setAdminToken(result.accessToken);
      localStorage.setItem('admin_token', result.accessToken);
      setShowLogin(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const handleLogout = () => {
    setAdminToken(null);
    localStorage.removeItem('admin_token');
    navigate('/games');
  };

  if (showLogin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-color)' }}>
        <form onSubmit={handleLogin} className="w-full max-w-sm space-y-4">
          <h1 className="text-2xl font-bold text-center">Admin Login</h1>
          {error && <p className="text-red-500 text-sm text-center">{error}</p>}
          <input
            type="text"
            placeholder="Username"
            value={loginForm.username}
            onChange={e => setLoginForm(p => ({ ...p, username: e.target.value }))}
            className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 text-white"
          />
          <input
            type="password"
            placeholder="Password"
            value={loginForm.password}
            onChange={e => setLoginForm(p => ({ ...p, password: e.target.value }))}
            className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 text-white"
          />
          <button type="submit" className="w-full p-3 rounded-lg bg-blue-500 text-white font-medium">Login</button>
          <button type="button" onClick={() => navigate('/games')} className="w-full p-3 rounded-lg border border-gray-700 text-gray-400">Back to App</button>
        </form>
      </div>
    );
  }

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const activePath = location.pathname;

  const handleNav = (path: string) => {
    navigate(path);
    setSidebarOpen(false);
  };

  const activeLabel = SECTIONS.find(s => s.path === activePath || (s.path !== '/admin' && activePath.startsWith(s.path)))?.label || 'Menu';

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-color)' }}>
      {/* Top bar with burger + title */}
      <header className="flex items-center gap-3 px-3 py-3 border-b border-gray-800" style={{ backgroundColor: 'var(--card-bg)' }}>
        <button onClick={() => setSidebarOpen(o => !o)} className="p-2 rounded-lg hover:bg-white/10 transition-colors">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" className="text-gray-300">
            {sidebarOpen ? (
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            ) : (
              <>
                <rect x="2" y="4" width="16" height="2" rx="1" />
                <rect x="2" y="9" width="16" height="2" rx="1" />
                <rect x="2" y="14" width="16" height="2" rx="1" />
              </>
            )}
          </svg>
        </button>
        <span className="text-sm font-semibold text-gray-200">{activeLabel}</span>
        <span className="ml-auto text-xs opacity-40">{user?.firstName || 'Admin'}</span>
      </header>

      {/* Sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          {/* Panel */}
          <aside className="relative w-60 flex-shrink-0 flex flex-col shadow-2xl" style={{ backgroundColor: 'var(--card-bg)' }}>
            <div className="p-4 border-b border-gray-800">
              <h1 className="font-bold text-lg">Admin</h1>
              <p className="text-xs opacity-50">{user?.firstName || 'Admin'}</p>
            </div>
            <nav className="flex-1 overflow-y-auto py-2">
              {SECTIONS.map(s => {
                const isActive = activePath === s.path || (s.path !== '/admin' && activePath.startsWith(s.path));
                return (
                  <button
                    key={s.key}
                    onClick={() => handleNav(s.path)}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                      isActive ? 'bg-blue-500/20 text-blue-400 border-r-2 border-blue-400' : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-gray-800">
              <button onClick={handleLogout} className="w-full py-2 text-xs text-gray-500 hover:text-white">Logout</button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route index element={<OverviewSection />} />
          <Route path="transactions" element={<TransactionsSection />} />
          <Route path="users" element={<UsersSection />} />
          <Route path="ledger" element={<LedgerSection />} />
          <Route path="games" element={<GamesSection />} />
          <Route path="sms" element={<SmsSection />} />
          <Route path="audit" element={<AuditLogSection />} />
          <Route path="config" element={<ConfigSection />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}
