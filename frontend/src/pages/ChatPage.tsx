import { FormEvent, useEffect, useRef, useState } from "react";
import { MessageSquarePlus, Send } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, streamChat } from "../services/api";
import type { Citation, Conversation, Message } from "../types/api";
import { MessageBubble } from "../components/MessageBubble";

export function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [searchParams] = useSearchParams();

  useEffect(() => { void loadConversations(); }, []);
  useEffect(() => {
    const conversation = searchParams.get("conversation");
    const suggestedQuestion = searchParams.get("question");
    if (conversation) void openConversation(conversation);
    if (suggestedQuestion) setQuestion(suggestedQuestion);
  }, [searchParams]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function loadConversations() {
    const result = await api.conversations();
    setConversations(result.data.items);
  }

  async function openConversation(id: string) {
    const result = await api.conversation(id);
    setActiveId(id);
    setMessages(result.data.messages);
  }

  function newChat() {
    setActiveId(undefined);
    setMessages([]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!question.trim() || loading) return;
    const userMessage: Message = { id: crypto.randomUUID(), conversation_id: activeId ?? "", role: "user", content: question, citations: [], created_at: new Date().toISOString() };
    const assistant: Message = { id: "streaming", conversation_id: activeId ?? "", role: "assistant", content: "", citations: [], created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, userMessage, assistant]);
    const asked = question;
    setQuestion("");
    setLoading(true);
    let nextConversationId = activeId;
    let assistantId = "streaming";
    try {
      await streamChat(asked, activeId, {
        onMeta(meta) {
          nextConversationId = meta.conversation_id;
          assistantId = meta.message_id;
          setActiveId(meta.conversation_id);
        },
        onToken(token) {
          setMessages((prev) => prev.map((msg) => msg.id === "streaming" ? { ...msg, content: msg.content + token } : msg));
        },
        onCitations(citations) {
          setMessages((prev) => prev.map((msg) => msg.id === "streaming" ? { ...msg, citations: citations as Citation[] } : msg));
        }
      });
      setMessages((prev) => prev.map((msg) => msg.id === "streaming" ? { ...msg, id: assistantId, conversation_id: nextConversationId ?? "" } : msg));
      await loadConversations();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-screen">
      <aside className="hidden w-72 shrink-0 border-r border-line bg-white md:block">
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <span className="font-semibold">Conversations</span>
          <button title="New chat" onClick={newChat} className="rounded border border-line p-2 hover:bg-slate-50"><MessageSquarePlus size={17} /></button>
        </div>
        <div className="space-y-1 p-3">
          {conversations.map((conversation) => (
            <button key={conversation.id} onClick={() => openConversation(conversation.id)} className={`w-full truncate rounded px-3 py-2 text-left text-sm ${activeId === conversation.id ? "bg-teal-50 text-brand" : "hover:bg-slate-100"}`}>
              {conversation.title}
            </button>
          ))}
        </div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-line bg-white px-5 py-4">
          <h1 className="font-semibold">Knowledge Assistant</h1>
          <p className="text-sm text-slate-600">Answers are constrained to indexed Confluence and Jira knowledge.</p>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {messages.length === 0 && <div className="mx-auto mt-20 max-w-xl text-center text-slate-600">Ask a question about connected enterprise knowledge.</div>}
          {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={submit} className="border-t border-line bg-white p-4">
          <div className="mx-auto flex max-w-4xl gap-3">
            <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={2} className="min-h-12 flex-1 resize-none rounded border border-line px-3 py-2 outline-none focus:border-brand" placeholder="Ask from Confluence or Jira..." />
            <button disabled={loading} className="grid h-12 w-12 place-items-center rounded bg-brand text-white hover:bg-teal-800 disabled:opacity-50" title="Send"><Send size={18} /></button>
          </div>
        </form>
      </section>
    </div>
  );
}
