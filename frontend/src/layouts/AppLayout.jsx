import { Bot, HelpCircle, History, LogOut, MessageCircleHeart, MessageSquarePlus, Moon, PanelLeftClose, PanelLeftOpen, Shield, Sparkles, Sun } from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../store/auth";

export function AppLayout() {
  const { logout, isAdmin, user } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(localStorage.getItem("theme") ?? "light");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  return (
    <div className="flex h-screen bg-slate-50 text-ink dark:bg-slate-950 dark:text-slate-100">
      <aside className={`flex shrink-0 flex-col border-r border-line bg-white transition-[width] duration-200 dark:border-slate-800 dark:bg-slate-900 ${sidebarOpen ? "w-64" : "w-20"}`}>
        <div className={`flex h-16 items-center border-b border-line dark:border-slate-800 ${sidebarOpen ? "justify-between gap-3 px-5" : "justify-center px-3"}`}>
          {sidebarOpen && (
            <Link to="/" className="flex min-w-0 items-center gap-3" title="Unified AI">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded bg-brand text-white"><Bot size={20} /></div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">Unified AI</div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">Enterprise assistant</div>
                </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen((value) => !value)}
            className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
          >
            {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
        </div>
        <nav className="flex-1 space-y-1 p-3 text-sm">
          <button onClick={() => navigate(`/?new=${Date.now()}`)} className={`flex w-full items-center rounded px-3 py-2 text-left font-medium text-brand hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950 ${sidebarOpen ? "gap-2" : "justify-center"}`} title="New Chat" aria-label="New Chat">
            <MessageSquarePlus size={17} /> {sidebarOpen && <span>New Chat</span>}
          </button>
          <NavLink to="/" title="Chat" aria-label="Chat" className={({ isActive }) => `flex items-center rounded px-3 py-2 ${sidebarOpen ? "gap-2" : "justify-center"} ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <Sparkles size={17} /> {sidebarOpen && <span>Chat</span>}
          </NavLink>
          <NavLink to="/history" title="Chat History" aria-label="Chat History" className={({ isActive }) => `flex items-center rounded px-3 py-2 ${sidebarOpen ? "gap-2" : "justify-center"} ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <History size={17} /> {sidebarOpen && <span>Chat History</span>}
          </NavLink>
          <NavLink to="/feedback" title="Feedback" aria-label="Feedback" className={({ isActive }) => `flex items-center rounded px-3 py-2 ${sidebarOpen ? "gap-2" : "justify-center"} ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <MessageCircleHeart size={17} /> {sidebarOpen && <span>Feedback</span>}
          </NavLink>
          <NavLink to="/faq" title="FAQ Questions" aria-label="FAQ Questions" className={({ isActive }) => `flex items-center rounded px-3 py-2 ${sidebarOpen ? "gap-2" : "justify-center"} ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            <HelpCircle size={17} /> {sidebarOpen && <span>FAQ Questions</span>}
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" title="Admin" aria-label="Admin" className={({ isActive }) => `flex items-center rounded px-3 py-2 ${sidebarOpen ? "gap-2" : "justify-center"} ${isActive ? "bg-teal-50 text-brand dark:bg-teal-950" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
              <Shield size={17} /> {sidebarOpen && <span>Admin</span>}
            </NavLink>
          )}
        </nav>
        <div className="border-t border-line p-3 dark:border-slate-800">
          {sidebarOpen && <div className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.full_name}</div>}
          {sidebarOpen && <div className="truncate text-xs text-slate-500 dark:text-slate-400 mb-2">{user?.email}</div>}
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className={`mb-2 flex w-full items-center justify-center rounded border border-line px-3 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 ${sidebarOpen ? "gap-2" : ""}`} title={theme === "dark" ? "Light mode" : "Dark mode"} aria-label={theme === "dark" ? "Light mode" : "Dark mode"}>
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} {sidebarOpen && (theme === "dark" ? "Light mode" : "Dark mode")}
          </button>
          <button onClick={logout} className={`mt-2 flex w-full items-center justify-center rounded border border-line px-3 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 ${sidebarOpen ? "gap-2" : ""}`} title="Logout" aria-label="Logout">
            <LogOut size={16} /> {sidebarOpen && "Logout"}
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
