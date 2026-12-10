export interface User {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
  updatedAt?: string;
}

export type DocumentStatus = "UPLOADED" | "PROCESSING" | "READY" | "FAILED";
export type VersionStatus = "PROCESSING" | "READY" | "FAILED";

export interface DocumentVersion {
  id: string;
  version: number;
  status: VersionStatus;
  pageCount: number | null;
  scannedPages: number | null;
  createdAt: string;
  errorMessage: string | null;
}

export interface Document {
  id: string;
  originalName: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  status: DocumentStatus;
  errorMessage: string | null;
  activeVersionId: string | null;
  createdAt: string;
  updatedAt: string;
  versions: DocumentVersion[];
}

export interface Citation {
  chunkId: string;
  documentId: string;
  filename: string;
  pageNumber: number | null;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations: Citation[] | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  _count: { messages: number };
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}
