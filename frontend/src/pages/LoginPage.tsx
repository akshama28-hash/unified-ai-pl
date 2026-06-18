import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../store/auth";

export function LoginPage() {
  const { login, user } = useAuth();
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("ChangeMe123!");
  const [error, setError] = useState("");
  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-lg border border-line bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Unified AI Platform</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in to your private knowledge assistant.</p>
        <label className="mt-6 block text-sm font-medium">Email</label>
        <input value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2 outline-none focus:border-brand" />
        <label className="mt-4 block text-sm font-medium">Password</label>
        <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2 outline-none focus:border-brand" />
        {error && <div className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <button className="mt-6 w-full rounded bg-brand px-4 py-2 font-medium text-white hover:bg-teal-800">Login</button>
      </form>
    </div>
  );
}

