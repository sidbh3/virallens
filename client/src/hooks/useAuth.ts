"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import * as api from "@/services/api";
import type { User } from "@/types";

interface UseAuthOptions {
  /** When true (default), redirect to /login if /auth/me returns 401. */
  requireAuth?: boolean;
}

export function useAuth(options: UseAuthOptions = {}) {
  const { requireAuth = false } = options;
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const redirected = useRef(false);

  const fetchMe = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { user: me } = await api.getMe();
      setUser(me);
    } catch (err) {
      setUser(null);
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        if (requireAuth && !redirected.current) {
          redirected.current = true;
          router.replace("/login");
        }
      } else {
        setError(err instanceof Error ? err.message : "Failed to load session");
      }
    } finally {
      setLoading(false);
    }
  }, [requireAuth, router]);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const handleLogin = useCallback(
    async (email: string, password: string) => {
      const { user: me } = await api.login(email, password);
      setUser(me);
      return me;
    },
    [],
  );

  const handleSignup = useCallback(
    async (name: string, email: string, password: string) => {
      const { user: me } = await api.signup(name, email, password);
      setUser(me);
      return me;
    },
    [],
  );

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      router.replace("/login");
    }
  }, [router]);

  return { user, loading, error, login: handleLogin, signup: handleSignup, logout: handleLogout, refresh: fetchMe };
}

export default useAuth;
