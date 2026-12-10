"use client";

import { useEffect, useRef, useState } from "react";
import { askQuestion, getConversationMessages } from "@/services/api";
import type { ChatMessage, Citation } from "@/types";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import CitationViewer from "@/components/CitationViewer";

interface ChatPanelProps {
  conversationId: string | null;
  onConversationCreated?: (id: string) => void;
}

export default function ChatPanel({ conversationId, onConversationCreated }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [abstainedNote, setAbstainedNote] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const currentConversationRef = useRef<string | null>(conversationId);

  useEffect(() => {
    currentConversationRef.current = conversationId;
    if (!conversationId) {
      setMessages([]);
      setAbstainedNote(false);
      setError(null);
      return;
    }
    setLoadingHistory(true);
    setError(null);
    getConversationMessages(conversationId)
      .then(({ messages: loaded }) => setMessages(loaded))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load messages"))
      .finally(() => setLoadingHistory(false));
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = question.trim();
    if (!q || sending) return;
    setQuestion("");
    setError(null);
    setAbstainedNote(false);
    setSending(true);

    const userMsg: ChatMessage = {
      id: `local-${Date.now()}`,
      role: "user",
      content: q,
      citations: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await askQuestion(q, currentConversationRef.current);
      if (!currentConversationRef.current) {
        currentConversationRef.current = res.conversationId;
        onConversationCreated?.(res.conversationId);
      }
      setAbstainedNote(res.abstained);
      const assistantMsg: ChatMessage = {
        id: res.messageId,
        role: "assistant",
        content: res.answer,
        citations: res.citations,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        {loadingHistory ? (
          <p className="text-center text-sm text-slate-500">Loading conversation…</p>
        ) : messages.length === 0 && !sending ? (
          <div className="mx-auto max-w-lg pt-16 text-center">
            <p className="text-lg font-semibold text-slate-900">Ask questions about your documents</p>
            <p className="mt-2 text-sm text-slate-500">
              Upload a document first, then ask anything — answers cite the exact page they came from.
              If the answer isn&apos;t in your documents, ViralLens will say so instead of guessing.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user" ? "bg-brand-600 text-white" : "bg-white text-slate-800 shadow-sm ring-1 ring-slate-200"
                  }`}
                >
                  <p>{m.content}</p>
                  {m.role === "assistant" && m.citations && m.citations.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Sources</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {m.citations.map((c) => (
                          <button
                            key={c.chunkId}
                            type="button"
                            onClick={() => setSelectedCitation(c)}
                            className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
                            title={`${c.filename} — click to view excerpt`}
                          >
                            {c.filename}
                            {c.pageNumber !== null && c.pageNumber !== undefined ? ` · p. ${c.pageNumber}` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
                  <span className="animate-pulse">Thinking… searching your documents</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {abstainedNote && (
            <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              No relevant information was found in your documents, so the answer above is limited to what was
              retrieved — nothing was invented.
            </p>
          )}
          {error && (
            <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <form onSubmit={(e) => void handleSend(e)} className="flex gap-2">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your documents…"
              aria-label="Your question"
              disabled={sending}
              autoComplete="off"
            />
            <Button type="submit" disabled={sending || !question.trim()}>
              {sending ? "Sending…" : "Send"}
            </Button>
          </form>
        </div>
      </div>

      <CitationViewer citation={selectedCitation} onClose={() => setSelectedCitation(null)} />
    </div>
  );
}
