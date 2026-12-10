"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import type { Conversation } from "@/types";
import Button from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/modal";

interface SidebarProps {
  conversations?: Conversation[];
  activeConversationId?: string | null;
  onSelectConversation?: (id: string) => void;
  onNewChat?: () => void;
  showChatHistory?: boolean;
}

export default function Sidebar({
  conversations = [],
  activeConversationId = null,
  onSelectConversation,
  onNewChat,
  showChatHistory = false,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handleNewChat = () => {
    if (onNewChat) {
      onNewChat();
    } else {
      router.push("/chat");
    }
  };

  const linkClass = (href: string) =>
    `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      pathname === href || (href === "/chat" && pathname?.startsWith("/chat"))
        ? "bg-brand-50 text-brand-700"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-4">
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            V
          </span>
          <span className="text-lg font-bold text-slate-900">ViralLens</span>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <Button onClick={handleNewChat} className="w-full">
          + New chat
        </Button>

        <nav className="mt-4 space-y-1">
          <Link href="/dashboard" className={linkClass("/dashboard")}>
            My documents
          </Link>
          <Link href="/chat" className={linkClass("/chat")}>
            Chat
          </Link>
        </nav>

        {showChatHistory && (
          <div className="mt-6">
            <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Chat history
            </p>
            {conversations.length === 0 ? (
              <p className="mt-2 px-3 text-sm text-slate-400">No conversations yet.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelectConversation?.(c.id)}
                      className={`w-full truncate rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        c.id === activeConversationId
                          ? "bg-brand-50 font-medium text-brand-700"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                      title={c.title}
                    >
                      {c.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 px-4 py-3">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setConfirmLogout(true)}>
              Log out
            </Button>
          </div>
        ) : (
          <p className="text-sm text-slate-400">Loading profile…</p>
        )}
      </div>
      <ConfirmModal
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => void logout()}
        title="Log out"
        description="Log out of ViralLens?"
        confirmLabel="Log out"
        cancelLabel="Cancel"
        confirmVariant="primary"
      />
    </aside>
  );
}
