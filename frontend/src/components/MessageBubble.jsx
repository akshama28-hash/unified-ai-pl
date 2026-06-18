import ReactMarkdown from "react-markdown";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { api } from "../services/api";
import { CitationCards } from "./CitationCards";

export function MessageBubble({ message }) {
  const isUser = message.role === "user";
  async function sendFeedback(rating) {
    const comment = rating < 0 ? window.prompt("What should be corrected or improved?") ?? undefined : undefined;
    await api.feedback(message.id, rating, comment);
  }
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-3xl rounded-lg px-4 py-3 shadow-sm ${isUser ? "bg-brand text-white" : "border border-line bg-white text-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"}`}>
        <div className="prose prose-sm max-w-none">
          <ReactMarkdown>{message.content}</ReactMarkdown>
        </div>
        {!isUser && <CitationCards citations={message.citations} />}
        {!isUser && message.id !== "streaming" && (
          <div className="mt-3 flex gap-2">
            <button title="Helpful" onClick={() => sendFeedback(1)} className="rounded border border-line p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><ThumbsUp size={15} /></button>
            <button title="Report issue or suggest improvement" onClick={() => sendFeedback(-1)} className="rounded border border-line p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><ThumbsDown size={15} /></button>
          </div>
        )}
      </div>
    </div>
  );
}
