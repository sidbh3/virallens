"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import Sidebar from "@/components/Sidebar";
import UploadDropzone from "@/components/UploadDropzone";
import DocumentList from "@/components/DocumentList";
import Button from "@/components/ui/button";

export default function DashboardPage() {
  const { user, loading } = useAuth({ requireAuth: true });
  const [refreshSignal, setRefreshSignal] = useState(0);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="animate-pulse text-sm text-slate-500">Loading your dashboard…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden md:block">
        <Sidebar />
      </div>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Welcome back, {user.name}</h1>
              <p className="mt-1 text-sm text-slate-500">
                Upload documents and ask grounded questions about them — every answer cites its source.
              </p>
            </div>
            <Link href="/chat">
              <Button>Go to chat →</Button>
            </Link>
          </div>

          <div className="mt-6">
            <UploadDropzone onUploaded={() => setRefreshSignal((s) => s + 1)} />
          </div>

          <div className="mt-6">
            <DocumentList refreshSignal={refreshSignal} />
          </div>
        </div>
      </main>
    </div>
  );
}
