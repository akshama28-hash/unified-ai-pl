import { useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api";

const fallbackQuestions = [
  "What Jira issues are currently blocking the release?",
  "Summarize the latest Confluence page about onboarding.",
  "Which project risks were mentioned most recently?",
  "What decisions were recorded for the current sprint?",
  "Find setup instructions for the Unified AI Platform.",
  "What open Jira tickets mention authentication?",
  "Which Confluence pages discuss deployment or rollback?",
  "Summarize recent support issues by priority."
];

export function FAQPage() {
  const [questions, setQuestions] = useState(fallbackQuestions);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api.faqQuestions()
      .then((result) => {
        const generated = result.data.questions;
        if (alive && Array.isArray(generated) && generated.length) {
          setQuestions(generated);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  return (
    <div className="h-screen overflow-y-auto bg-slate-50 p-6 dark:bg-slate-950 dark:text-slate-100">
      <div className="mb-5">
        <h1 className="text-lg font-semibold">FAQ Questions</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Use common enterprise knowledge prompts as a starting point for source-grounded answers.</p>
      </div>
      {loading && <div className="mb-4 text-sm text-slate-600 dark:text-slate-400">Loading source-aware questions...</div>}
      <div className="grid gap-3 md:grid-cols-2">
        {questions.map((question) => (
          <Link key={question} to={`/?question=${encodeURIComponent(question)}`} className="rounded-lg border border-line bg-white p-4 shadow-sm hover:border-brand dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 text-brand"><MessageSquareText size={20} /></div>
            <div className="font-medium">{question}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
