"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import type { Settings } from "@/types";

export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const noopSubscribe = () => () => {};

/** true setelah komponen ter-mount di browser (aman untuk localStorage / static export). */
export function useMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function usePermission(permission: string | string[]): boolean {
  const can = useAuth((s) => s.can);
  useAuth((s) => s.user); // re-render saat user berubah
  return can(permission);
}

/** Shortcut keyboard global. keys: "F2", "F9", "Escape", "ctrl+k" */
export function useHotkeys(map: Record<string, (e: KeyboardEvent) => void>, enabled = true) {
  const ref = useRef(map);
  useLayoutEffect(() => {
    ref.current = map;
  });
  useEffect(() => {
    if (!enabled) return;
    const handler = (e: KeyboardEvent) => {
      const key = (e.ctrlKey || e.metaKey ? "ctrl+" : "") + (e.key.length === 1 ? e.key.toLowerCase() : e.key);
      const fn = ref.current[key];
      if (fn) {
        e.preventDefault();
        fn(e);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled]);
}

export function useSettings() {
  const token = useAuth((s) => s.token);
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await api.get<{ data: Settings }>("/settings")).data.data,
    enabled: !!token,
    staleTime: 5 * 60_000,
  });
}

export function usePublicSettings() {
  return useQuery({
    queryKey: ["settings", "public"],
    queryFn: async () => (await api.get<{ data: { store_name: string; store_logo_url: string | null } }>("/settings/public")).data.data,
    staleTime: 10 * 60_000,
    retry: 1,
  });
}
