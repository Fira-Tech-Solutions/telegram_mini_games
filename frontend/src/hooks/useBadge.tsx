import { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface BadgeContextValue {
  walletBadge: number;
  setWalletBadge: (count: number) => void;
}

const BadgeContext = createContext<BadgeContextValue>({
  walletBadge: 0,
  setWalletBadge: () => {},
});

export function BadgeProvider({ children }: { children: ReactNode }) {
  const [walletBadge, setWalletBadgeState] = useState(0);

  const setWalletBadge = useCallback((count: number) => {
    setWalletBadgeState(count);
  }, []);

  return (
    <BadgeContext.Provider value={{ walletBadge, setWalletBadge }}>
      {children}
    </BadgeContext.Provider>
  );
}

export function useBadge() {
  return useContext(BadgeContext);
}
