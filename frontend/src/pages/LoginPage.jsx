import { useEffect, useState } from "react";
import { Bot, Database, Lock, Moon, Search, Sun } from "lucide-react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../store/auth";

export function LoginPage() {
  const { login, register, user } = useAuth();
  const [mode, setMode] = useState("login");
  const [theme, setTheme] = useState(localStorage.getItem("theme") ?? "light");
  const [email, setEmail] = useState("admin@example.com");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("ChangeMe123!");
  const [error, setError] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  if (user) return <Navigate to="/" replace />;

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({ email, full_name: fullName, password });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
  }

  return (
    <div className="grid min-h-screen bg-slate-100 text-ink dark:bg-slate-950 dark:text-slate-100 lg:grid-cols-[1fr_430px]">
      <section className="flex min-h-[52vh] flex-col justify-between p-8 lg:min-h-screen lg:p-12">
        <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="self-start rounded border border-line bg-white p-2 dark:border-slate-800 dark:bg-slate-900" title="Toggle theme">
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-3 rounded border border-line bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 place-items-center rounded bg-brand text-white"><Bot size={22} /></div>
            <span className="font-semibold">Unified AI Platform</span>
          </div>
          <h1 className="text-4xl font-semibold leading-tight lg:text-5xl">Private enterprise ChatGPT for Confluence and Jira knowledge.</h1>
          <p className="mt-5 max-w-2xl text-base text-slate-600 dark:text-slate-400">
            Ask natural-language questions, retrieve source-grounded answers, review citations, and let admins manage users, roles, MCP servers, sync jobs, audit logs, and usage.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <Feature icon={<Search size={19} />} title="Grounded Q&A" text="Answers are constrained to indexed enterprise sources." />
            <Feature icon={<Database size={19} />} title="MCP Sync" text="Connect configurable Confluence and Jira MCP servers." />
            <Feature icon={<Lock size={19} />} title="RBAC" text="JWT authentication with Admin and User roles." />
          </div>
        </div>
        <p className="mt-8 text-sm text-slate-500">Built for local development with FastAPI, React, PostgreSQL, and Redis.</p>
      </section>

      <aside className="flex items-center border-l border-line bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <form onSubmit={submit} className="w-full">
          <h2 className="text-2xl font-semibold">{mode === "login" ? "Sign in" : "Register user account"}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === "login" ? "Access your private knowledge assistant." : "New registrations are created with the User role only."}
          </p>
          {mode === "register" && (
            <>
              <label className="mt-6 block text-sm font-medium">Full name</label>
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1 w-full rounded border border-line bg-white px-3 py-2 outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-950" />
            </>
          )}
          <label className={`${mode === "login" ? "mt-6" : "mt-4"} block text-sm font-medium`}>Email</label>
          <input value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded border border-line bg-white px-3 py-2 outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-950" />
          <label className="mt-4 block text-sm font-medium">Password</label>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded border border-line bg-white px-3 py-2 outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-950" />
          {error && <div className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</div>}
          <button className="mt-6 w-full rounded bg-brand px-4 py-2 font-medium text-white hover:bg-teal-800">{mode === "login" ? "Login" : "Register"}</button>
          <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }} className="mt-3 w-full rounded border border-line px-4 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            {mode === "login" ? "New user? Register" : "Already registered? Login"}
          </button>
        </form>
      </aside>
    </div>
  );
}

function Feature({ icon, title, text }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 text-brand">{icon}</div>
      <div className="font-semibold">{title}</div>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{text}</p>
    </div>
  );
}
