"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Spinner } from "@/components/ui/misc";
import { homePath, useAuth } from "@/stores/auth";

/** Beranda: arahkan ke halaman sesuai role (atau ke login). */
export default function Home() {
  const router = useRouter();
  const { hydrated, token, user } = useAuth();

  useEffect(() => {
    if (!hydrated) return;
    router.replace(token && user ? homePath(user) : "/login/");
  }, [hydrated, token, user, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner className="size-8" />
    </div>
  );
}
