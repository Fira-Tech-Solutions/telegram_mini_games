import { useState, useEffect, useCallback } from 'react';
import { API_URL, authTelegram, getProfile, setAuthToken, type UserProfile } from '../api/client';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        ready: () => void;
        expand: () => void;
        requestFullscreen?: () => void;
        isFullscreen?: boolean;
        setHeaderColor?: (color: string) => void;
        setBackgroundColor?: (color: string) => void;
        isVersionAtLeast?: (version: string) => boolean;
        themeParams: {
          bg_color?: string;
          text_color?: string;
          hint_color?: string;
          link_color?: string;
          button_color?: string;
          button_text_color?: string;
        };
        colorScheme: 'light' | 'dark';
        user?: {
          id: number;
          first_name: string;
          last_name?: string;
          username?: string;
          photo_url?: string;
        };
      };
    };
  }
}

export interface AuthUser extends UserProfile {
  isAdmin?: boolean;
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const authenticate = useCallback(async () => {
    try {
      const tg = window.Telegram?.WebApp;
      const initData = tg?.initData;

      if (initData) {
        const result = await authTelegram(initData);
        setAuthToken(result.accessToken);
        localStorage.setItem('auth_token', result.accessToken);
        setUser({ ...result.user, isAdmin: result.isAdmin });
      } else {
        const existing = localStorage.getItem('auth_token');
        if (existing) {
          setAuthToken(existing);
          const profile = await getProfile();
          const adminRes = await fetch(`${API_URL}/api/auth/check-admin`, {
            headers: { Authorization: `Bearer ${existing}` },
          });
          const { isAdmin } = await adminRes.json().catch(() => ({ isAdmin: false }));
          setUser({ ...profile, isAdmin });
        } else {
          setError('No initData available. Open via Telegram Mini App.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auth failed');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await getProfile();
      setUser((prev) => ({ ...profile, isAdmin: prev?.isAdmin }));
    } catch {
      // silently fail
    }
  }, []);

  useEffect(() => {
    authenticate();
  }, [authenticate]);

  return { user, loading, error, refreshProfile };
}
