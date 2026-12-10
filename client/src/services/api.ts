import axios, { AxiosError } from "axios";
import type {
  ApiEnvelope,
  ChatMessage,
  Citation,
  Conversation,
  Document,
  User,
} from "@/types";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

function extractError(err: unknown): Error {
  if (axios.isAxiosError(err)) {
    const data = (err as AxiosError<ApiEnvelope<unknown>>).response?.data;
    if (data?.error) return new Error(data.error);
    if (err.response?.status === 401) return new Error("Your session has expired. Please log in again.");
    return new Error(err.message || "Request failed");
  }
  return err instanceof Error ? err : new Error("Request failed");
}

/** Unwrap the { success, data, error } envelope; throw on failure. */
async function unwrap<T>(promise: Promise<{ data: ApiEnvelope<T> }>): Promise<T> {
  try {
    const res = await promise;
    if (!res.data.success || res.data.data === undefined) {
      throw new Error(res.data.error || "Request failed");
    }
    return res.data.data;
  } catch (err) {
    throw extractError(err);
  }
}

// ---------- Auth ----------
export async function signup(name: string, email: string, password: string): Promise<{ user: User }> {
  return unwrap(api.post<ApiEnvelope<{ user: User }>>("/auth/signup", { name, email, password }));
}

export async function login(email: string, password: string): Promise<{ user: User }> {
  return unwrap(api.post<ApiEnvelope<{ user: User }>>("/auth/login", { email, password }));
}

export async function logout(): Promise<void> {
  await unwrap(api.post<ApiEnvelope<Record<string, never>>>("/auth/logout", {}));
}

export async function getMe(): Promise<{ user: User }> {
  return unwrap(api.get<ApiEnvelope<{ user: User }>>("/auth/me"));
}

// ---------- Documents ----------
export async function listDocuments(): Promise<{ documents: Document[] }> {
  return unwrap(api.get<ApiEnvelope<{ documents: Document[] }>>("/documents"));
}

export async function uploadDocument(file: File): Promise<{ document: Document }> {
  const form = new FormData();
  form.append("file", file);
  return unwrap(
    api.post<ApiEnvelope<{ document: Document }>>("/documents/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  );
}

export async function getDocumentStatus(id: string): Promise<{
  status: Document["status"];
  activeVersion: Document["versions"][number] | null;
  errorMessage: string | null;
}> {
  return unwrap(api.get<ApiEnvelope<{
    status: Document["status"];
    activeVersion: Document["versions"][number] | null;
    errorMessage: string | null;
  }>>(`/documents/${id}/status`));
}

export async function uploadNewVersion(id: string, file: File): Promise<{ document: Document }> {
  const form = new FormData();
  form.append("file", file);
  return unwrap(
    api.post<ApiEnvelope<{ document: Document }>>(`/documents/${id}/versions`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  );
}

export async function deleteDocument(id: string): Promise<void> {
  await unwrap(api.delete<ApiEnvelope<Record<string, never>>>(`/documents/${id}`));
}

// ---------- Chat ----------
export interface AskResponse {
  answer: string;
  citations: Citation[];
  conversationId: string;
  messageId: string;
  abstained: boolean;
}

export async function askQuestion(question: string, conversationId?: string | null): Promise<AskResponse> {
  return unwrap(
    api.post<ApiEnvelope<AskResponse>>("/chat", { question, conversationId: conversationId ?? undefined }),
  );
}

export async function listConversations(): Promise<{ conversations: Conversation[] }> {
  return unwrap(api.get<ApiEnvelope<{ conversations: Conversation[] }>>("/chat/conversations"));
}

export async function getConversationMessages(id: string): Promise<{ messages: ChatMessage[] }> {
  return unwrap(api.get<ApiEnvelope<{ messages: ChatMessage[] }>>(`/chat/${id}/messages`));
}

export async function deleteConversation(id: string): Promise<void> {
  await unwrap(api.delete<ApiEnvelope<Record<string, never>>>(`/chat/${id}`));
}

export async function clearConversation(id: string): Promise<void> {
  await unwrap(api.post<ApiEnvelope<Record<string, never>>>(`/chat/${id}/clear`, {}));
}

export { api };
export default api;
