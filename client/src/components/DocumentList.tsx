"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deleteDocument, listDocuments, uploadNewVersion } from "@/services/api";
import type { Document } from "@/types";
import Button from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/modal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { validateFile } from "@/components/UploadDropzone";

const STATUS_STYLES: Record<Document["status"], string> = {
  UPLOADED: "bg-slate-100 text-slate-700",
  PROCESSING: "bg-amber-100 text-amber-800",
  READY: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-700",
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function fileTypeLabel(mimeType: string, name: string): string {
  const ext = name.split(".").pop()?.toUpperCase();
  if (ext && ["PDF", "DOCX", "TXT", "CSV"].includes(ext)) return ext;
  if (mimeType.includes("pdf")) return "PDF";
  if (mimeType.includes("word")) return "DOCX";
  if (mimeType.includes("csv")) return "CSV";
  if (mimeType.includes("text")) return "TXT";
  return "FILE";
}

interface DocumentListProps {
  /** Increment to force a reload (e.g. after an upload). */
  refreshSignal?: number;
}

export default function DocumentList({ refreshSignal = 0 }: DocumentListProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Document | null>(null);
  const [versionUploadId, setVersionUploadId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const versionTargetRef = useRef<string | null>(null);

  const fetchDocs = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      const { documents: docs } = await listDocuments();
      setDocuments(docs);
      return docs;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
      return [];
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDocs();
  }, [fetchDocs, refreshSignal]);

  // Poll while any document is still being processed.
  useEffect(() => {
    const pending = documents.some((d) => d.status === "UPLOADED" || d.status === "PROCESSING");
    if (!pending) return;
    const timer = setInterval(() => {
      void fetchDocs(false);
    }, 3000);
    return () => clearInterval(timer);
  }, [documents, fetchDocs]);

  const handleDelete = async () => {
    const doc = pendingDelete;
    if (!doc) return;
    setPendingDelete(null);
    setDeletingId(doc.id);
    setActionError(null);
    try {
      await deleteDocument(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  };

  const handleVersionFile = async (files: FileList | null) => {
    const targetId = versionTargetRef.current;
    if (!targetId || !files || files.length === 0) return;
    const file = files[0];
    const validationError = validateFile(file);
    if (validationError) {
      setActionError(validationError);
      return;
    }
    setVersionUploadId(targetId);
    setActionError(null);
    try {
      const { document } = await uploadNewVersion(targetId, file);
      // The server returns the updated document; if a future response ever
      // omits it, refetch instead of crashing on `document.id`.
      if (document) {
        setDocuments((prev) => prev.map((d) => (d.id === document.id ? document : d)));
      } else {
        await fetchDocs(false);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Version upload failed");
    } finally {
      setVersionUploadId(null);
      versionTargetRef.current = null;
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent>
          <p className="text-sm text-slate-500">Loading documents…</p>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent>
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
          <div className="mt-3">
            <Button variant="secondary" size="sm" onClick={() => void fetchDocs()}>
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>My documents ({documents.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {actionError && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            {actionError}
          </p>
        )}
        {documents.length === 0 ? (
          <p className="text-sm text-slate-500">
            No documents yet. Upload a PDF, DOCX, TXT or CSV above to start asking questions about it.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {documents.map((doc) => {
              const active = doc.versions.find((v) => v.id === doc.activeVersionId) ?? doc.versions[doc.versions.length - 1];
              return (
                <li key={doc.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {fileTypeLabel(doc.mimeType, doc.originalName)}
                      </span>
                      <p className="truncate text-sm font-medium text-slate-900" title={doc.originalName}>
                        {doc.originalName}
                      </p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[doc.status]}`}>
                        {doc.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatSize(doc.fileSize)} · Uploaded {formatDate(doc.createdAt)}
                      {active ? (
                        <> · Version {active.version} · {active.pageCount ?? "—"} pages
                          {active.scannedPages ? ` (${active.scannedPages} scanned)` : ""}</>
                      ) : null}
                      {doc.versions.length > 1 ? ` · ${doc.versions.length} versions` : ""}
                    </p>
                    {doc.status === "FAILED" && doc.errorMessage && (
                      <p className="mt-1 text-xs text-red-600">{doc.errorMessage}</p>
                    )}
                    {doc.status === "PROCESSING" && (
                      <p className="mt-1 text-xs text-amber-700">Processing… this list refreshes automatically.</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={versionUploadId === doc.id}
                      onClick={() => {
                        versionTargetRef.current = doc.id;
                        fileInputRef.current?.click();
                      }}
                    >
                      {versionUploadId === doc.id ? "Uploading…" : "Upload new version"}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={deletingId === doc.id}
                      onClick={() => setPendingDelete(doc)}
                    >
                      {deletingId === doc.id ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.csv"
          className="hidden"
          onChange={(e) => void handleVersionFile(e.target.files)}
        />
        <ConfirmModal
          open={pendingDelete !== null}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => void handleDelete()}
          title="Delete document"
          description={
            pendingDelete
              ? `Delete "${pendingDelete.originalName}" and all its versions? This cannot be undone.`
              : ""
          }
          confirmLabel="Delete"
          confirmVariant="danger"
          loading={deletingId !== null}
        />
      </CardContent>
    </Card>
  );
}
