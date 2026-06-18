import type { ApiResponse, Conversation, ConversationDetail, Feedback, Page, Role, Source, SyncJob, User } from "../types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

type Tokens = { access_token: string; refresh_token: string; token_type: string };

export const tokenStore = {
  get access() {
    return localStorage.getItem("access_token");
  },
  set(tokens: Tokens) {
    localStorage.setItem("access_token", tokens.access_token);
    localStorage.setItem("refresh_token", tokens.refresh_token);
  },
  clear() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  }
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (tokenStore.access) headers.set("Authorization", `Bearer ${tokenStore.access}`);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(error.detail ?? "Request failed");
  }
  return response.json();
}

export const api = {
  async login(email: string, password: string) {
    const result = await request<ApiResponse<Tokens>>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    tokenStore.set(result.data);
    return result.data;
  },
  me: () => request<ApiResponse<User>>("/auth/me"),
  conversations: () => request<ApiResponse<Page<Conversation>>>("/chat/conversations"),
  conversation: (id: string) => request<ApiResponse<ConversationDetail>>(`/chat/conversations/${id}`),
  deleteConversation: (id: string) => request<ApiResponse<{ status: string }>>(`/chat/conversations/${id}`, { method: "DELETE" }),
  ask: (question: string, conversation_id?: string) => request<ApiResponse<unknown>>("/chat", { method: "POST", body: JSON.stringify({ question, conversation_id }) }),
  feedback: (message_id: string, rating: number, comment?: string) => request<ApiResponse<{ status: string }>>("/chat/feedback", { method: "POST", body: JSON.stringify({ message_id, rating, comment }) }),
  feedbackList: () => request<ApiResponse<Page<Feedback>>>("/chat/feedback/submitted"),
  users: () => request<ApiResponse<Page<User>>>("/users"),
  createUser: (payload: Record<string, unknown>) => request<ApiResponse<User>>("/users", { method: "POST", body: JSON.stringify(payload) }),
  updateUser: (id: string, payload: Record<string, unknown>) => request<ApiResponse<User>>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteUser: (id: string) => request<ApiResponse<{ status: string }>>(`/users/${id}`, { method: "DELETE" }),
  roles: () => request<ApiResponse<Role[]>>("/users/roles"),
  createRole: (payload: Record<string, unknown>) => request<ApiResponse<Role>>("/users/roles", { method: "POST", body: JSON.stringify(payload) }),
  updateRole: (id: string, payload: Record<string, unknown>) => request<ApiResponse<Role>>(`/users/roles/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteRole: (id: string) => request<ApiResponse<{ status: string }>>(`/users/roles/${id}`, { method: "DELETE" }),
  sources: () => request<ApiResponse<Page<Source>>>("/sources"),
  createSource: (payload: Record<string, unknown>) => request<ApiResponse<Source>>("/sources", { method: "POST", body: JSON.stringify(payload) }),
  syncSource: (sourceId: string) => request<ApiResponse<{ status: string }>>(`/sources/${sourceId}/sync`, { method: "POST" }),
  syncJobs: () => request<ApiResponse<Page<SyncJob>>>("/sources/sync-jobs"),
  usage: () => request<ApiResponse<{ total_tokens: number; request_count: number; total_prompt_tokens: number; total_completion_tokens: number }>>("/admin/usage"),
  auditLogs: () => request<ApiResponse<Page<{ id: string; action: string; resource_type: string; created_at: string }>>>("/admin/audit-logs")
};

export async function streamChat(question: string, conversationId: string | undefined, handlers: { onToken: (token: string) => void; onMeta: (meta: Record<string, string>) => void; onCitations: (citations: unknown[]) => void }) {
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(tokenStore.access ? { Authorization: `Bearer ${tokenStore.access}` } : {})
    },
    body: JSON.stringify({ question, conversation_id: conversationId })
  });
  if (!response.ok || !response.body) throw new Error("Streaming request failed");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      if (!part.startsWith("data: ")) continue;
      const event = JSON.parse(part.slice(6));
      if (event.type === "token") handlers.onToken(event.content);
      if (event.type === "meta") handlers.onMeta(event);
      if (event.type === "citations") handlers.onCitations(event.citations);
    }
  }
}
