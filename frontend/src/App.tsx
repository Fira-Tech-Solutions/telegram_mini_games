import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { BadgeProvider } from './hooks/useBadge';
import AppShell from './navigation/AppShell';
import { getLastTab } from './navigation/BottomNav';

// Lazy-loaded screens
const HomeScreen = lazy(() => import('./screens/HomeScreen'));
const WalletScreen = lazy(() => import('./screens/WalletScreen'));
const HistoryScreen = lazy(() => import('./screens/HistoryScreen'));
const ProfileScreen = lazy(() => import('./screens/ProfileScreen'));

// Lazy-loaded admin shell (will be built in Step 1)
const AdminShell = lazy(() => import('./admin/AdminShell'));

// Lazy-loaded games
const CoinFlip = lazy(() => import('./games/CoinFlip'));

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="text-lg opacity-60">Loading...</div>
    </div>
  );
}

function AppContent() {
  const { user, loading, error, refreshProfile } = useAuth();

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      const isDark = tg.colorScheme === 'dark';
      document.documentElement.setAttribute('data-theme', tg.colorScheme);
      tg.ready();
      tg.expand();
      try {
        const bgColor = isDark ? '#1a1a2e' : '#ffffff';
        tg.setHeaderColor?.(bgColor);
        tg.setBackgroundColor?.(bgColor);
      } catch {
        // Ignore on unsupported Telegram WebApp versions
      }
      if (typeof tg.requestFullscreen === 'function' && !tg.isFullscreen) {
        try {
          tg.requestFullscreen();
        } catch {
          // Fallback to expand() on clients that disallow fullscreen
        }
      }
    }
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-red-500 text-lg">{error}</div>
      </div>
    );
  }

  return (
    <div className="tg-safe-top">
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {/* Admin routes — completely separate shell, not inside AppShell */}
          <Route path="/admin/*" element={<AdminShell user={user} />} />

          <Route element={<AppShell />}>
            <Route path="/games" element={<HomeScreen user={user} />} />
            <Route path="/games/coin-flip" element={<CoinFlip />} />
            <Route
              path="/wallet"
              element={<WalletScreen user={user} onRefresh={refreshProfile} />}
            />
            <Route path="/history" element={<HistoryScreen user={user} />} />
            <Route path="/profile" element={<ProfileScreen user={user} />} />
            <Route path="*" element={<Navigate to={getLastTab()} replace />} />
          </Route>
        </Routes>
      </Suspense>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <BadgeProvider>
        <Suspense fallback={<LoadingFallback />}>
          <AppContent />
        </Suspense>
      </BadgeProvider>
    </BrowserRouter>
  );
}

export default App;
