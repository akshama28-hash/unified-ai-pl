import ReactMarkdown from "react-markdown";
import { Check, Clipboard, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { api } from "../services/api";
import { CitationCards } from "./CitationCards";

export function MessageBubble({ message }) {
  const isUser = message.role === "user";
  const timestamp = formatIstDateTime(message.created_at);
  const [feedbackRating, setFeedbackRating] = useState(null);
  const [copied, setCopied] = useState(false);
  async function sendFeedback(rating) {
    const comment = rating < 0 ? window.prompt("What should be corrected or improved?") ?? undefined : undefined;
    if (rating < 0 && !comment) return;
    await api.feedback(message.id, rating, comment);
    setFeedbackRating(rating);
  }
  async function copyResponse() {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }
  return (
    <div className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      <div className="mb-1 px-1 text-xs text-slate-500 dark:text-slate-400">{timestamp}</div>
      <div className={`max-w-3xl rounded-lg px-4 py-3 shadow-sm ${isUser ? "bg-brand text-white" : "border border-line bg-white text-ink dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"}`}>
        <div className="prose prose-sm max-w-none">
          <ReactMarkdown>{message.content}</ReactMarkdown>
        </div>
        {!isUser && <CitationCards citations={message.citations} />}
        {!isUser && message.id !== "streaming" && (
          <div className="mt-3 flex gap-2">
            <button title={copied ? "Copied" : "Copy response"} onClick={copyResponse} className={`rounded border p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 ${copied ? "border-teal-600 bg-teal-50 text-teal-700 dark:border-teal-500 dark:bg-teal-950 dark:text-teal-300" : "border-line dark:border-slate-700"}`}>
              {copied ? <Check size={15} /> : <Clipboard size={15} />}
            </button>
            <button title="Helpful" onClick={() => sendFeedback(1)} className={`rounded border p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 ${feedbackRating > 0 ? "border-green-600 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-300" : "border-line dark:border-slate-700"}`}><ThumbsUp size={15} /></button>
            <button title="Report issue or suggest improvement" onClick={() => sendFeedback(-1)} className={`rounded border p-1.5 hover:bg-red-50 dark:hover:bg-red-950 ${feedbackRating < 0 ? "border-red-600 bg-red-50 text-red-700 dark:border-red-500 dark:bg-red-950 dark:text-red-300" : "border-line dark:border-slate-700"}`}><ThumbsDown size={15} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

function formatIstDateTime(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  }).format(date);
}
