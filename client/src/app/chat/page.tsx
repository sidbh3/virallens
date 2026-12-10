"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { clearConversation, deleteConversation, listConversations } from "@/services/api";
import type { Conversation } from "@/types";
import Sidebar from "@/components/Sidebar";
import ChatPanel from "@/components/ChatPanel";
import Button from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/modal";

export default function ChatPage() {
  const { user, loading } = useAuth({ requireAuth: true });
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"clear" | "delete" | null>(null);
  // Remount ChatPanel to reset its local message state on new/clear.
  const [panelKey, setPanelKey] = useState(0);

  const fetchConversations = useCallback(async () => {
    try {
      const { conversations: list } = await listConversations();
      setConversations(list);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to load conversations");
    }
  }, []);

  useEffect(() => {
    if (user) void fetchConversations();
  }, [user, fetchConversations]);

  const handleNewChat = () => {
    setActiveId(null);
    setPanelKey((k) => k + 1);
  };

  const handleConversationCreated = useCallback(
    (id: string) => {
      setActiveId(id);
      void fetchConversations();
    },
    [fetchConversations],
  );

  const handleClear = async () => {
    if (!activeId) return;
    setConfirmAction(null);
    setClearing(true);
    try {
      await clearConversation(activeId);
      setPanelKey((k) => k + 1);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to clear conversation");
    } finally {
      setClearing(false);
    }
  };

  const handleDelete = async () => {
    if (!activeId) return;
    setConfirmAction(null);
    setDeleting(true);
    try {
      await deleteConversation(activeId);
      setConversations((prev) => prev.filter((c) => c.id !== activeId));
      setActiveId(null);
      setPanelKey((k) => k + 1);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to delete conversation");
    } finally {
      setDeleting(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="animate-pulse text-sm text-slate-500">Loading chat…</p>
      </div>
    );
  }

  const active = conversations.find((c) => c.id === activeId);

  return (
    <div className="flex h-screen bg-slate-50">
      <div className="hidden md:block">
        <Sidebar
          conversations={conversations}
          activeConversationId={activeId}
          onSelectConversation={setActiveId}
          onNewChat={handleNewChat}
          showChatHistory
        />
      </div>
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <h1 className="truncate text-base font-semibold text-slate-900">
            {active ? active.title : "New chat"}
          </h1>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={handleNewChat}>
              New chat
            </Button>
            {activeId && (
              <>
                <Button variant="secondary" size="sm" disabled={clearing} onClick={() => setConfirmAction("clear")}>
                  {clearing ? "Clearing…" : "Clear conversation"}
                </Button>
                <Button variant="danger" size="sm" disabled={deleting} onClick={() => setConfirmAction("delete")}>
                  {deleting ? "Deleting…" : "Delete conversation"}
                </Button>
              </>
            )}
          </div>
        </header>
        {listError && (
          <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-700 sm:px-6">
            {listError}
          </p>
        )}
        <div className="min-h-0 flex-1">
          <ChatPanel key={panelKey} conversationId={activeId} onConversationCreated={handleConversationCreated} />
        </div>
      </main>
      <ConfirmModal
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => void (confirmAction === "clear" ? handleClear() : handleDelete())}
        title={confirmAction === "clear" ? "Clear conversation" : "Delete conversation"}
        description={
          confirmAction === "clear"
            ? "Clear all messages in this conversation?"
            : "Delete this conversation and all its messages? This cannot be undone."
        }
        confirmLabel={confirmAction === "clear" ? "Clear" : "Delete"}
        confirmVariant={confirmAction === "clear" ? "primary" : "danger"}
        loading={clearing || deleting}
      />
    </div>
  );
}
