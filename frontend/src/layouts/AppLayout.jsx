import { Bot, HelpCircle, History, LogOut, MessageCircleHeart, Moon, Shield, Sparkles, Sun } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../store/auth";

export function AppLayout() {
  const { logout, isAdmin, user } = useAuth();
  const [theme, setTheme] = useState(localStorage.getItem("theme") ?? "light");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  return (
    <div className="flex h-screen bg-slate-50 text-ink dark:bg-slate-950 dark:text-slate-100">
      <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-white dark:border-slate-800 dark:bg-slate-900">
        <Link to="/" className="flex h-16 items-center gap-3 border-b border-line px-5 dark:border-slate-800">
          <div className="grid h-9 w-9 place-items-center rounded bg-brand text-white"><Bot size={20} /></div>
          <div>
            <div className="text-sm font-semibold">Unified AI</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Enterprise assistant</div>
          </div>
        </Link>
        <nav className="flex-1 space-y-1 p-3 text-sm">
          <NavLink to="/" className={({ isActive }) => `flex items-center gap-2 rounded px-3 py-2 ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <Sparkles size={17} /> Chat
          </NavLink>
          <NavLink to="/history" className={({ isActive }) => `flex items-center gap-2 rounded px-3 py-2 ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <History size={17} /> Chat History
          </NavLink>
          <NavLink to="/feedback" className={({ isActive }) => `flex items-center gap-2 rounded px-3 py-2 ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <MessageCircleHeart size={17} /> Feedback
          </NavLink>
          <NavLink to="/faq" className={({ isActive }) => `flex items-center gap-2 rounded px-3 py-2 ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <HelpCircle size={17} /> FAQ Questions
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => `flex items-center gap-2 rounded px-3 py-2 ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
              <Shield size={17} /> Admin
            </NavLink>
          )}
        </nav>
        <div className="border-t border-line p-3 dark:border-slate-800">
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="mb-2 flex w-full items-center justify-center gap-2 rounded border border-line px-3 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <div className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</div>
          <button onClick={logout} className="mt-2 flex w-full items-center justify-center gap-2 rounded border border-line px-3 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
