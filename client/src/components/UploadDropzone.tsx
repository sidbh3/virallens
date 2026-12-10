"use client";

import { useRef, useState } from "react";
import { uploadDocument } from "@/services/api";
import type { Document } from "@/types";
import Button from "@/components/ui/button";

const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".csv"];
const ACCEPTED_MIME = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/csv",
  "application/csv",
]);
const MAX_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export function validateFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const extOk = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mimeOk = ACCEPTED_MIME.has(file.type) || file.type === "";
  if (!extOk && !mimeOk) {
    return `Unsupported file type. Accepted: PDF, DOCX, TXT, CSV.`;
  }
  if (file.size > MAX_SIZE_BYTES) {
    return `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum is 20 MB.`;
  }
  if (file.size === 0) {
    return "File is empty.";
  }
  return null;
}

interface UploadDropzoneProps {
  onUploaded?: (doc: Document) => void;
}

export default function UploadDropzone({ onUploaded }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      setSuccess(null);
      return;
    }
    setError(null);
    setSuccess(null);
    setUploading(true);
    try {
      const { document } = await uploadDocument(file);
      setSuccess(`"${document.originalName}" uploaded — now processing.`);
      onUploaded?.(document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload a document"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragOver ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-white hover:border-brand-500 hover:bg-brand-50/50"
        }`}
      >
        <p className="text-3xl" aria-hidden>
          📄
        </p>
        <p className="mt-2 text-sm font-medium text-slate-900">
          {uploading ? "Uploading…" : "Drag & drop a document here, or click to browse"}
        </p>
        <p className="mt-1 text-xs text-slate-500">PDF, DOCX, TXT or CSV · up to 20 MB</p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.txt,.csv"
          className="hidden"
          disabled={uploading}
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="mt-4">
          <Button variant="secondary" size="sm" disabled={uploading}>
            {uploading ? "Uploading…" : "Choose file"}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {success && <p className="mt-2 text-sm text-green-600">{success}</p>}
    </div>
  );
}
