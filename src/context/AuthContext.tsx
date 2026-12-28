import React, { createContext, useContext, useState, useEffect } from 'react';

export interface ImpersonatorInfo {
  id: number;
  name: string;
  email: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'manager' | 'staff' | 'client' | 'director';
  unit_id?: number | null;
  unit?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  managed_department_id?: number | null;
  is_unit_head?: boolean | number;
  managed_units?: string[];
  managed_unit_ids?: number[];
  phone?: string | null;
  is_acting_manager?: boolean;
  acting_manager_unit?: string | null;
  acting_manager_unit_id?: number | null;
  acting_manager_department_id?: number | null;
  avatar_url?: string | null;
  company?: string | null;
  sector?: string | null;
  division?: string | null;
  department?: string | null;
  impersonated_by?: ImpersonatorInfo | null;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  isImpersonating: boolean;
  impersonatedBy: ImpersonatorInfo | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  startImpersonation: (targetToken: string, targetUser: User) => void;
  stopImpersonation: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('cdi_token'));
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = async () => {
    const currentToken = localStorage.getItem('cdi_token');
    if (!currentToken) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${currentToken}` },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const data = await res.json();
      if (data.user) {
        setUser(data.user);
      } else {
        // If impersonation token expired, automatically restore Admin's original token if present
        const savedAdminToken = localStorage.getItem('cdi_admin_restore_token');
        if (savedAdminToken && savedAdminToken !== currentToken) {
          localStorage.setItem('cdi_token', savedAdminToken);
          localStorage.removeItem('cdi_admin_restore_token');
          setToken(savedAdminToken);
          const adminRes = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${savedAdminToken}` },
          });
          const adminData = await adminRes.json().catch(() => ({}));
          if (adminData.user) {
            setUser(adminData.user);
            return;
          }
        }
        localStorage.removeItem('cdi_token');
        localStorage.removeItem('cdi_admin_restore_token');
        setToken(null);
        setUser(null);
      }
    } catch (err) {
      console.error('Failed to fetch user (timeout or server down):', err);
      localStorage.removeItem('cdi_token');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = (newToken: string, newUser: User) => {
    localStorage.setItem('cdi_token', newToken);
    localStorage.removeItem('cdi_admin_restore_token');
    setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    localStorage.removeItem('cdi_token');
    localStorage.removeItem('cdi_admin_restore_token');
    setToken(null);
    setUser(null);
  };

  const startImpersonation = (targetToken: string, targetUser: User) => {
    const currentAdminToken = localStorage.getItem('cdi_token');
    if (currentAdminToken && !localStorage.getItem('cdi_admin_restore_token')) {
      localStorage.setItem('cdi_admin_restore_token', currentAdminToken);
    }
    localStorage.setItem('cdi_token', targetToken);
    setToken(targetToken);
    setUser(targetUser);
  };

  const stopImpersonation = async (): Promise<boolean> => {
    const currentImpToken = localStorage.getItem('cdi_token');
    if (currentImpToken) {
      try {
        await fetch('/api/auth/impersonate/stop', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentImpToken}` },
        });
      } catch {
        // Best-effort audit log
      }
    }

    const savedAdminToken = localStorage.getItem('cdi_admin_restore_token');
    localStorage.removeItem('cdi_admin_restore_token');

    if (!savedAdminToken) {
      localStorage.removeItem('cdi_token');
      setToken(null);
      setUser(null);
      return false;
    }

    localStorage.setItem('cdi_token', savedAdminToken);
    setToken(savedAdminToken);

    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${savedAdminToken}` },
      });
      const data = await res.json();
      if (data.user) {
        setUser(data.user);
        return true;
      }
    } catch {}

    localStorage.removeItem('cdi_token');
    setToken(null);
    setUser(null);
    return false;
  };

  const impersonatedBy = user?.impersonated_by || null;
  const isImpersonating = Boolean(impersonatedBy || localStorage.getItem('cdi_admin_restore_token'));

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isImpersonating,
        impersonatedBy,
        login,
        logout,
        refreshUser,
        startImpersonation,
        stopImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
