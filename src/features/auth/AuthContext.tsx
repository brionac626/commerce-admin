import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setOnAuthExpired } from '@/api/client';
import { clearStoredAuth, loadStoredAuth, saveStoredAuth, type User } from '@/api/auth-storage';
import { extractProblemMessage } from '@/lib/format';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const stored = loadStoredAuth();
    return stored?.user?.role === 'admin' ? stored.user : null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const logout = useCallback(() => {
    clearStoredAuth();
    setUser(null);
  }, []);

  useEffect(() => {
    setOnAuthExpired(() => {
      setUser(null);
    });
  }, []);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      const stored = loadStoredAuth();
      if (!stored) {
        if (active) setIsLoading(false);
        return;
      }
      const { data, error } = await api.GET('/api/v1/auth/me');
      if (!active) return;
      if (error || !data || data.role !== 'admin') {
        clearStoredAuth();
        setUser(null);
      } else {
        const latest = loadStoredAuth();
        if (latest) {
          saveStoredAuth({ ...latest, user: data });
        }
        setUser(data);
      }
      setIsLoading(false);
    }
    void verifySession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data, error } = await api.POST('/api/v1/auth/login', {
      body: { email, password },
    });
    if (error || !data) {
      throw new Error(extractProblemMessage(error, '帳號或密碼錯誤'));
    }
    if (data.user.role !== 'admin') {
      clearStoredAuth();
      throw new Error('此帳號為一般會員，需要管理員權限才能登入後台');
    }
    saveStoredAuth({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    });
    setUser(data.user);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
