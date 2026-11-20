"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { User } from "@/types";

interface AuthState {
  token: string | null;
  user: User | null;
  hydrated: boolean;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User) => void;
  logout: () => void;
  can: (permission: string | string[]) => boolean;
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      hydrated: false,
      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
      /** true jika user punya SALAH SATU permission yang diberikan. */
      can: (permission) => {
        const user = get().user;
        if (!user) return false;
        if (user.is_owner) return true;
        const list = Array.isArray(permission) ? permission : [permission];
        return list.some((p) => user.permissions?.includes(p));
      },
    }),
    {
      name: "pos-auth",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ token: s.token, user: s.user }),
    },
  ),
);

/*
 * Tandai store sudah terhidrasi dari localStorage.
 * Catatan: JANGAN memanggil `useAuth` di dalam `onRehydrateStorage` — localStorage bersifat sinkron,
 * sehingga callback itu berjalan saat `create()` belum selesai (useAuth masih TDZ) dan error-nya
 * ditelan diam-diam → `hydrated` tidak pernah true → halaman loading terus.
 */
if (typeof window !== "undefined") {
  const markHydrated = () => useAuth.setState({ hydrated: true });
  if (useAuth.persist.hasHydrated()) markHydrated();
  else useAuth.persist.onFinishHydration(markHydrated);
}

/** Halaman beranda sesuai role: kasir langsung ke halaman kasir. */
export function homePath(user: User | null): string {
  if (!user) return "/login/";
  const perms = user.permissions ?? [];
  if (user.is_owner || perms.includes("dashboard.view")) return "/dashboard/";
  if (perms.includes("pos.access")) return "/kasir/";
  if (perms.includes("sales.view-own") || perms.includes("sales.view-all")) return "/transaksi/";
  return "/profil/";
}
