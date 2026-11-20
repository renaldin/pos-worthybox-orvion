"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { Eye, EyeOff, Lock, LogIn, Mail, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { usePublicSettings } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { homePath, useAuth } from "@/stores/auth";
import type { User } from "@/types";

const schema = z.object({
  email: z.string().min(1, "Email wajib diisi.").email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const { token, user, hydrated, setAuth } = useAuth();
  const { data: store } = usePublicSettings();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  useEffect(() => {
    if (hydrated && token && user) router.replace(homePath(user));
  }, [hydrated, token, user, router]);

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError("");
    try {
      const res = await api.post<{ data: { token: string; user: User }; message: string }>("/auth/login", { ...values, device_name: navigator.userAgent.slice(0, 90) });
      setAuth(res.data.data.token, res.data.data.user);
      toast.success(res.data.message);
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("/login") ? next : homePath(res.data.data.user));
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-[oklch(0.45_0.2_268)] via-[oklch(0.5_0.2_285)] to-[oklch(0.55_0.18_310)] lg:block">
        <div className="absolute -left-20 -top-20 size-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-32 right-0 size-[28rem] rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <ShoppingBag className="size-6" />
            </div>
            <span className="text-lg font-bold">{store?.store_name ?? "POS Kasir"}</span>
          </div>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <h2 className="text-4xl font-bold leading-tight">
              Kelola penjualan toko
              <br />
              lebih cepat & rapi.
            </h2>
            <p className="mt-4 max-w-md text-white/80">Kasir, stok, shift, hingga laporan laba rugi dalam satu aplikasi yang bisa dipakai di komputer, tablet, maupun HP.</p>
          </motion.div>
          <p className="text-sm text-white/60">© {new Date().getFullYear()} {store?.store_name ?? "POS Kasir"}</p>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="w-full max-w-sm">
          <div className="mb-8 text-center lg:text-left">
            {store?.store_logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.store_logo_url} alt="" className="mx-auto mb-4 size-14 rounded-2xl object-cover lg:mx-0" />
            )}
            <h1 className="text-2xl font-bold tracking-tight">Masuk ke akun Anda</h1>
            <p className="mt-1 text-sm text-muted-foreground">Gunakan email dan password yang diberikan admin toko.</p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {serverError && (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm font-medium text-destructive">
                {serverError}
              </div>
            )}
            <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="email" type="email" autoComplete="username" autoFocus placeholder="nama@toko.com" className="pl-9" aria-invalid={!!form.formState.errors.email} {...form.register("email")} />
              </div>
            </Field>
            <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="px-9"
                  aria-invalid={!!form.formState.errors.password}
                  {...form.register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
              {!form.formState.isSubmitting && <LogIn />}
              Masuk
            </Button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
