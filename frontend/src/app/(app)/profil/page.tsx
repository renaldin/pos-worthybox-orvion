"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Save } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/misc";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { initials } from "@/lib/utils";
import { useAuth } from "@/stores/auth";
import type { User } from "@/types";

export default function ProfilPage() {
  const qc = useQueryClient();
  const { user, setUser } = useAuth();
  const [profile, setProfile] = React.useState({ name: user?.name ?? "", email: user?.email ?? "", phone: user?.phone ?? "" });
  const [avatar, setAvatar] = React.useState<File | null>(null);
  const [pw, setPw] = React.useState({ current_password: "", password: "", password_confirmation: "" });
  const [pErr, setPErr] = React.useState<Record<string, string>>({});
  const [pwErr, setPwErr] = React.useState<Record<string, string>>({});

  const saveProfile = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append("name", profile.name);
      fd.append("email", profile.email);
      if (profile.phone) fd.append("phone", profile.phone);
      if (avatar) fd.append("avatar", avatar);
      return (await api.post<{ data: User; message: string }>("/auth/profile", fd)).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setUser({ ...user!, ...res.data });
      setPErr({});
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e) => {
      setPErr(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const savePw = useMutation({
    mutationFn: async () => (await api.put("/auth/password", pw)).data,
    onSuccess: (res) => {
      toast.success(res.message);
      setPw({ current_password: "", password: "", password_confirmation: "" });
      setPwErr({});
    },
    onError: (e) => {
      setPwErr(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Profil Saya" description="Perbarui data diri dan password Anda." />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="Data Diri" />
          <CardBody>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                saveProfile.mutate();
              }}
            >
              <div className="flex items-center gap-4">
                {avatar || user?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar ? URL.createObjectURL(avatar) : user!.avatar_url!} alt="Foto profil" className="size-16 rounded-2xl object-cover" />
                ) : (
                  <span className="flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-lg font-bold text-primary">{initials(user?.name)}</span>
                )}
                <div>
                  <div className="mb-1 flex flex-wrap gap-1">
                    {user?.roles?.map((r) => (
                      <Badge key={r}>{r}</Badge>
                    ))}
                  </div>
                  <label className="cursor-pointer text-sm font-medium text-primary hover:underline">
                    Ganti foto
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setAvatar(e.target.files?.[0] ?? null)} />
                  </label>
                  {pErr.avatar && <p className="text-xs text-destructive">{pErr.avatar}</p>}
                </div>
              </div>
              <Field label="Nama" htmlFor="p-name" required error={pErr.name}>
                <Input id="p-name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
              </Field>
              <Field label="Email" htmlFor="p-email" required error={pErr.email}>
                <Input id="p-email" type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
              </Field>
              <Field label="Telepon" htmlFor="p-phone" error={pErr.phone}>
                <Input id="p-phone" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
              </Field>
              <Button type="submit" loading={saveProfile.isPending}>
                <Save /> Simpan Profil
              </Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Ubah Password" description="Sesi login di perangkat lain akan dikeluarkan." />
          <CardBody>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                savePw.mutate();
              }}
            >
              <Field label="Password saat ini" htmlFor="pw-cur" required error={pwErr.current_password}>
                <Input id="pw-cur" type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} />
              </Field>
              <Field label="Password baru" htmlFor="pw-new" required error={pwErr.password} hint="Minimal 8 karakter, mengandung huruf & angka.">
                <Input id="pw-new" type="password" autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
              </Field>
              <Field label="Konfirmasi password baru" htmlFor="pw-conf" required>
                <Input id="pw-conf" type="password" autoComplete="new-password" value={pw.password_confirmation} onChange={(e) => setPw({ ...pw, password_confirmation: e.target.value })} />
              </Field>
              <Button type="submit" variant="outline" loading={savePw.isPending} disabled={!pw.current_password || !pw.password}>
                <KeyRound /> Ubah Password
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </PageContainer>
  );
}
