"use client";

import type { Citation } from "@/types";
import Button from "@/components/ui/button";

interface CitationViewerProps {
  citation: Citation | null;
  onClose: () => void;
}

export default function CitationViewer({ citation, onClose }: CitationViewerProps) {
  if (!citation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Citation details"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-base font-semibold text-slate-900">Source</h3>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close citation">
            ✕
          </Button>
        </div>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="font-medium text-slate-500">Document</dt>
            <dd className="mt-0.5 break-words text-slate-900">{citation.filename}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Page</dt>
            <dd className="mt-0.5 text-slate-900">
              {citation.pageNumber !== null && citation.pageNumber !== undefined
                ? `Page ${citation.pageNumber}`
                : "Page not recorded"}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Chunk ID</dt>
            <dd className="mt-0.5 break-all font-mono text-xs text-slate-700">{citation.chunkId}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Excerpt</dt>
            <dd className="mt-0.5 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-slate-800">
              {citation.excerpt}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
