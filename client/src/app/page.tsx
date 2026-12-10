"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getMe } from "@/services/api";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    getMe()
      .then(() => router.replace("/dashboard"))
      .catch(() => router.replace("/login"));
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="text-center">
        <p className="text-lg font-bold text-slate-900">ViralLens</p>
        <p className="mt-2 animate-pulse text-sm text-slate-500">Checking your session…</p>
      </div>
    </main>
  );
}
