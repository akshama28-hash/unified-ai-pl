import { useEffect, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api";

export function HistoryPage() {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const result = await api.conversations();
    setConversations(result.data.items);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function remove(id) {
    await api.deleteConversation(id);
    await load();
  }

  return (
    <div className="h-screen overflow-y-auto bg-slate-50 p-6 dark:bg-slate-950 dark:text-slate-100">
      <div className="mb-5">
        <h1 className="text-lg font-semibold">Chat History</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">View past questions, reopen conversations, rerun follow-ups, or delete old history.</p>
      </div>
      <div className="rounded-lg border border-line bg-white dark:border-slate-800 dark:bg-slate-900">
        {loading && <div className="p-4 text-sm text-slate-600 dark:text-slate-400">Loading history</div>}
        {!loading && conversations.length === 0 && <div className="p-4 text-sm text-slate-600 dark:text-slate-400">No conversations yet.</div>}
        {conversations.map((conversation) => (
          <div key={conversation.id} className="flex items-center justify-between gap-4 border-b border-line p-4 last:border-0 dark:border-slate-800">
            <div className="min-w-0">
              <div className="truncate font-medium">{conversation.title}</div>
              <div className="text-xs text-slate-500">Updated {new Date(conversation.updated_at).toLocaleString()}</div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link to={`/?conversation=${conversation.id}`} title="Open conversation" className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><ExternalLink size={16} /></Link>
              <button onClick={() => remove(conversation.id)} title="Delete history item" className="rounded border border-line p-2 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:hover:bg-red-950"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
