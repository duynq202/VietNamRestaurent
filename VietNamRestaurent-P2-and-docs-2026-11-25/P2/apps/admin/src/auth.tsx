import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Admin, api, getToken, onSessionExpired, setToken } from './api';

interface AuthCtx {
  admin: Admin | null; loading: boolean; can: (p: string) => boolean;
  login: (email: string, password: string) => Promise<void>; logout: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>(null as any);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(!!getToken());

  const clear = useCallback(() => { setToken(null); setAdmin(null); }, []);
  useEffect(() => { onSessionExpired(clear); }, [clear]);
  useEffect(() => {
    if (!getToken()) return;
    api<Admin>('GET', '/me').then(setAdmin).catch(clear).finally(() => setLoading(false));
  }, [clear]);

  const value = useMemo<AuthCtx>(() => ({
    admin, loading,
    can: (p) => !!admin?.permissions.includes(p),
    login: async (email, password) => {
      const r = await api<{ token: string }>('POST', '/auth/login', { email, password });
      setToken(r.token);
      setAdmin(await api<Admin>('GET', '/me'));
    },
    logout: async () => { try { await api('POST', '/auth/logout'); } catch { /* session may already be gone */ } clear(); },
  }), [admin, loading, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
