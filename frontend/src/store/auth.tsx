import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type React from "react";
import { api, tokenStore } from "../services/api";
import type { User } from "../types/api";

type AuthContextValue = {
  user?: User;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.access) {
      setLoading(false);
      return;
    }
    api.me().then((result) => setUser(result.data)).finally(() => setLoading(false));
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    isAdmin: Boolean(user?.roles.some((role) => role.name === "Admin")),
    async login(email, password) {
      await api.login(email, password);
      const result = await api.me();
      setUser(result.data);
    },
    logout() {
      tokenStore.clear();
      setUser(undefined);
    }
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
