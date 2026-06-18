import { ExternalLink } from "lucide-react";

export function CitationCards({ citations }) {
  if (!citations.length) return null;
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      {citations.map((citation, index) => (
        <a key={`${citation.url}-${index}`} href={citation.url} target="_blank" rel="noreferrer" className="rounded border border-line bg-white p-3 text-sm shadow-sm hover:border-brand dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-1 flex items-start justify-between gap-2">
            <span className="font-medium text-ink dark:text-slate-100">{citation.title}</span>
            <ExternalLink size={15} className="shrink-0 text-slate-400" />
          </div>
          <div className="mb-2 text-xs uppercase tracking-wide text-accent">{citation.source_type}</div>
          <p className="line-clamp-3 text-slate-600 dark:text-slate-400">{citation.snippet}</p>
        </a>
      ))}
    </div>
  );
}
