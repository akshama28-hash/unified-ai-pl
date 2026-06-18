import { useEffect, useState } from "react";
import { MessageCircleHeart } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import type { Feedback } from "../types/api";

export function FeedbackPage() {
  const [items, setItems] = useState<Feedback[]>([]);

  useEffect(() => {
    api.feedbackList().then((result) => setItems(result.data.items));
  }, []);

  return (
    <div className="h-screen overflow-y-auto p-6">
      <div className="mb-5">
        <h1 className="text-lg font-semibold">Feedback</h1>
        <p className="text-sm text-slate-600">Review answer ratings and comments you submitted from assistant responses.</p>
      </div>
      <div className="mb-5 rounded-lg border border-line bg-white p-4">
        <div className="flex items-start gap-3">
          <MessageCircleHeart className="mt-1 text-brand" size={20} />
          <div>
            <h2 className="font-semibold">Report issues or suggest improvements</h2>
            <p className="mt-1 text-sm text-slate-600">Open a conversation, use the thumbs controls on an assistant answer, and include a comment when the answer needs correction or improvement.</p>
            <Link to="/history" className="mt-3 inline-flex rounded bg-brand px-3 py-2 text-sm font-medium text-white">Open chat history</Link>
          </div>
        </div>
      </div>
      <div className="rounded-lg border border-line bg-white">
        {items.length === 0 && <div className="p-4 text-sm text-slate-600">No feedback submitted yet.</div>}
        {items.map((item) => (
          <div key={item.id} className="border-b border-line p-4 last:border-0">
            <div className="flex items-center justify-between gap-4">
              <span className={`rounded px-2 py-1 text-xs font-medium ${item.rating > 0 ? "bg-teal-50 text-brand" : "bg-amber-50 text-accent"}`}>
                {item.rating > 0 ? "Helpful" : "Needs improvement"}
              </span>
              <span className="text-xs text-slate-500">{new Date(item.created_at).toLocaleString()}</span>
            </div>
            {item.comment && <p className="mt-2 text-sm text-slate-700">{item.comment}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

