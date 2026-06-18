import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, tokenStore } from "../services/api";

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
  const [user, setUser] = useState();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.access) {
      setLoading(false);
      return;
    }
    api.me().then((result) => setUser(result.data)).finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    isAdmin: Boolean(user?.roles.some((role) => role.name === "Admin")),
    async login(email, password) {
      await api.login(email, password);
      const result = await api.me();
      setUser(result.data);
    },
    async register(payload) {
      await api.register(payload);
      await api.login(payload.email, payload.password);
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
