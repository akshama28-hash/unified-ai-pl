import { Navigate } from "react-router-dom";
import { useAuth } from "../store/auth";

export function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading, isAdmin } = useAuth();
  if (loading) return <div className="grid h-screen place-items-center text-sm text-slate-600">Loading</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}
