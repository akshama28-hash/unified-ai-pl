import { useEffect, useRef, useState } from "react";
import { BookOpen, Briefcase, CheckSquare, MessageSquarePlus, Send, SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, streamChat } from "../services/api";
import { MessageBubble } from "../components/MessageBubble";

export function ChatPage() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState();
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [sourceTypes, setSourceTypes] = useState(["confluence", "jira"]);
  const [composerHelp, setComposerHelp] = useState(false);
  const bottomRef = useRef(null);
  const [searchParams] = useSearchParams();

  useEffect(() => { void loadConversations(); }, []);
  useEffect(() => {
    const newConversation = searchParams.get("new");
    const conversation = searchParams.get("conversation");
    const suggestedQuestion = searchParams.get("question");
    if (newConversation) {
      newChat();
      setQuestion("");
      return;
    }
    if (conversation) void openConversation(conversation);
    if (suggestedQuestion) setQuestion(suggestedQuestion);
  }, [searchParams]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function loadConversations() {
    const result = await api.conversations();
    setConversations(result.data.items);
  }

  async function openConversation(id) {
    const result = await api.conversation(id);
    setActiveId(id);
    setMessages(result.data.messages);
  }

  function newChat() {
    setActiveId(undefined);
    setMessages([]);
  }

  async function submit(event) {
    event.preventDefault();
    if (!question.trim() || loading) return;
    const userMessage = { id: crypto.randomUUID(), conversation_id: activeId ?? "", role: "user", content: question, citations: [], created_at: new Date().toISOString() };
    const assistant = { id: "streaming", conversation_id: activeId ?? "", role: "assistant", content: "", citations: [], created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, userMessage, assistant]);
    const asked = question;
    setQuestion("");
    setLoading(true);
    let nextConversationId = activeId;
    let assistantId = "streaming";
    try {
      await streamChat(asked, activeId, sourceTypes, {
        onMeta(meta) {
          nextConversationId = meta.conversation_id;
          assistantId = meta.message_id;
          setActiveId(meta.conversation_id);
        },
        onToken(token) {
          setMessages((prev) => prev.map((msg) => msg.id === "streaming" ? { ...msg, content: msg.content + token } : msg));
        },
        onCitations(citations) {
          setMessages((prev) => prev.map((msg) => msg.id === "streaming" ? { ...msg, citations } : msg));
        }
      });
      setMessages((prev) => prev.map((msg) => msg.id === "streaming" ? { ...msg, id: assistantId, conversation_id: nextConversationId ?? "" } : msg));
      await loadConversations();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 dark:text-slate-100">
      {/* <aside className="hidden w-72 shrink-0 border-r border-line bg-white md:block dark:border-slate-800 dark:bg-slate-900">
        <div className="flex h-16 items-center justify-between border-b border-line px-4 dark:border-slate-800">
          <span className="font-semibold">Conversations</span>
          <button title="New chat" onClick={newChat} className="rounded border border-line p-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><MessageSquarePlus size={17} /></button>
        </div>
        <div className="space-y-1 p-3">
          {conversations.map((conversation) => (
            <button key={conversation.id} onClick={() => openConversation(conversation.id)} className={`w-full truncate rounded px-3 py-2 text-left text-sm ${activeId === conversation.id ? "bg-teal-50 text-brand dark:bg-teal-950" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
              {conversation.title}
            </button>
          ))}
        </div>
      </aside> */}
      <section className="flex min-w-0 flex-1 flex-col">
        {/* <div className="border-b border-line bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="font-semibold">Knowledge Assistant</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Answers are constrained to indexed Confluence and Jira knowledge.</p>
        </div> */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {messages.length === 0 && <div className="mx-auto mt-20 max-w-xl text-center text-slate-600 dark:text-slate-400"><h1 className="font-bold">Knowledge Assistant</h1></div>}
          {messages.length === 0 && <div className="mx-auto max-w-xl text-center text-slate-600 dark:text-slate-400">Answers are constrained to indexed Confluence and Jira knowledge.</div>}
          {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={submit} className="border-t border-line bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-4xl space-y-3">
            <fieldset className="rounded border border-line bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950" aria-label="Answer source filters">
              <div className="mb-2 flex items-center justify-between gap-3">
                <legend className="flex items-center gap-2 text-sm font-medium"><SlidersHorizontal size={16} /> Answer from</legend>
                <button type="button" onClick={() => setComposerHelp(!composerHelp)} className="text-xs text-brand underline">Accessibility help</button>
              </div>
              <div className="flex flex-wrap gap-2">
                <SourceToggle icon={<BookOpen size={15} />} label="Confluence" value="confluence" selected={sourceTypes.includes("confluence")} onToggle={toggleSource} />
                <SourceToggle icon={<Briefcase size={15} />} label="Jira" value="jira" selected={sourceTypes.includes("jira")} onToggle={toggleSource} />
              </div>
              {composerHelp && (
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400" role="note">
                  Use Tab to move through source filters, Space to toggle a source, and Enter or the send button to submit. At least one source should be selected for grounded answers.
                </p>
              )}
            </fieldset>
            <div className="flex gap-3">
              <label className="sr-only" htmlFor="chat-question">Ask a question</label>
              <textarea id="chat-question" value={question} onChange={(event) => setQuestion(event.target.value)} rows={2} className="min-h-12 flex-1 resize-none rounded border border-line bg-white px-3 py-2 outline-none focus:border-brand dark:border-slate-700 dark:bg-slate-950" placeholder="Ask from selected enterprise sources..." aria-describedby="source-filter-summary" />
              <button disabled={loading || sourceTypes.length === 0} className="grid h-12 w-12 place-items-center rounded bg-brand text-white hover:bg-teal-800 disabled:opacity-50" title="Send" aria-label="Send question"><Send size={18} /></button>
            </div>
            <div id="source-filter-summary" className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
              <CheckSquare size={14} /> Selected sources: {sourceTypes.length ? sourceTypes.join(", ") : "none"}
            </div>
          </div>
        </form>
      </section>
    </div>
  );

  function toggleSource(value) {
    setSourceTypes((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  }
}

function SourceToggle({ icon, label, value, selected, onToggle }) {
  return (
    <button
      type="button"
      onClick={() => onToggle(value)}
      aria-pressed={selected}
      className={`inline-flex items-center gap-2 rounded border px-3 py-2 text-sm ${selected ? "border-brand bg-teal-50 text-brand dark:bg-teal-950" : "border-line bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"}`}
    >
      {icon} {label}
    </button>
  );
}
