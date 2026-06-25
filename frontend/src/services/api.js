const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

export const tokenStore = {
  get access() {
    return localStorage.getItem("access_token");
  },
  set(tokens) {
    localStorage.setItem("access_token", tokens.access_token);
    localStorage.setItem("refresh_token", tokens.refresh_token);
  },
  clear() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  }
};

async function request(path, options = {}) {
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

function query(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const api = {
  async login(email, password) {
    const result = await request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    tokenStore.set(result.data);
    return result.data;
  },
  register: (payload) => request("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  me: () => request("/auth/me"),
  conversations: () => request("/chat/conversations"),
  conversation: (id) => request(`/chat/conversations/${id}`),
  deleteConversation: (id) => request(`/chat/conversations/${id}`, { method: "DELETE" }),
  ask: (question, conversation_id) => request("/chat", { method: "POST", body: JSON.stringify({ question, conversation_id }) }),
  feedback: (message_id, rating, comment) => request("/chat/feedback", { method: "POST", body: JSON.stringify({ message_id, rating, comment }) }),
  feedbackList: () => request("/chat/feedback/submitted"),
  faqQuestions: () => request("/faq/questions"),
  users: () => request("/users"),
  createUser: (payload) => request("/users", { method: "POST", body: JSON.stringify(payload) }),
  updateUser: (id, payload) => request(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteUser: (id) => request(`/users/${id}`, { method: "DELETE" }),
  roles: () => request("/users/roles"),
  createRole: (payload) => request("/users/roles", { method: "POST", body: JSON.stringify(payload) }),
  updateRole: (id, payload) => request(`/users/roles/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteRole: (id) => request(`/users/roles/${id}`, { method: "DELETE" }),
  sources: () => request("/sources"),
  createSource: (payload) => request("/sources", { method: "POST", body: JSON.stringify(payload) }),
  updateSource: (id, payload) => request(`/sources/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteSource: (id) => request(`/sources/${id}`, { method: "DELETE" }),
  syncSource: (sourceId) => request(`/sources/${sourceId}/sync`, { method: "POST" }),
  syncJobs: () => request("/sources/sync-jobs"),
  usage: () => request("/admin/usage"),
  auditLogs: (params = {}) => request(`/admin/audit-logs${query(params)}`),
  auditExportUrl: (params = {}) => `${API_BASE}/admin/audit-logs/export${query(params)}`,
  adminFeedback: (params = {}) => request(`/admin/feedback${query(params)}`)
};

export async function streamChat(question, conversationId, sourceTypes, handlers) {
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(tokenStore.access ? { Authorization: `Bearer ${tokenStore.access}` } : {})
    },
    body: JSON.stringify({ question, conversation_id: conversationId, source_types: sourceTypes })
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
