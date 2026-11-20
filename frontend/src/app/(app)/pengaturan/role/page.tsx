"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { confirm, Modal } from "@/components/ui/dialog";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Badge, Card, Skeleton } from "@/components/ui/misc";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { PermissionModule, Role } from "@/types";

function RoleEditor({ role, open, onOpenChange }: { role: Role | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const [name, setName] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState("");
  const { data: modules } = useQuery({ queryKey: ["permissions"], queryFn: async () => (await api.get<{ data: PermissionModule[] }>("/permissions")).data.data });

  React.useEffect(() => {
    if (open) {
      setName(role?.name ?? "");
      setSelected(new Set(role?.permissions ?? []));
      setError("");
    }
  }, [open, role]);

  const toggle = (p: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(p)) n.delete(p);
    else n.add(p);
    return n;
  });
  const toggleModule = (m: PermissionModule, on: boolean) => setSelected((s) => {
    const n = new Set(s);
    m.permissions.forEach((p) => (on ? n.add(p.name) : n.delete(p.name)));
    return n;
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload = { name, permissions: [...selected] };
      return (role ? await api.put(`/roles/${role.id}`, payload) : await api.post("/roles", payload)).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["roles"] });
      qc.invalidateQueries({ queryKey: ["roles-list"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      onOpenChange(false);
    },
    onError: (e) => {
      setError(fieldErrors(e).name ?? "");
      toast.error(errorMessage(e));
    },
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={role ? `Ubah Role: ${role.name}` : "Role Baru"}
      description="Centang aksi yang diizinkan untuk setiap modul. Otorisasi juga ditegakkan di server."
      footer={
        <>
          <span className="mr-auto self-center text-sm text-muted-foreground">{selected.size} permission dipilih</span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!name.trim()}>
            Simpan Role
          </Button>
        </>
      }
    >
      <Field label="Nama Role" htmlFor="role-name" required error={error} className="mb-5 max-w-sm">
        <Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!!role?.is_system} placeholder="contoh: Gudang" />
      </Field>
      {!modules ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {modules.map((m) => {
            const all = m.permissions.every((p) => selected.has(p.name));
            const some = m.permissions.some((p) => selected.has(p.name));
            return (
              <div key={m.module} className={cn("rounded-xl border p-3", some && "border-primary/40 bg-primary-soft/30")}>
                <label className="mb-2 flex cursor-pointer items-center gap-2 font-semibold">
                  <Checkbox
                    checked={all}
                    ref={(el) => {
                      if (el) el.indeterminate = some && !all;
                    }}
                    onChange={(e) => toggleModule(m, e.target.checked)}
                  />
                  {m.label}
                </label>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 pl-6">
                  {m.permissions.map((p) => (
                    <label key={p.name} className="flex cursor-pointer items-center gap-1.5 text-sm">
                      <Checkbox checked={selected.has(p.name)} onChange={() => toggle(p.name)} />
                      {p.label}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

export default function RolePage() {
  const qc = useQueryClient();
  const [editing, setEditing] = React.useState<Role | null>(null);
  const [open, setOpen] = React.useState(false);
  const { data: roles, isLoading } = useQuery({ queryKey: ["roles"], queryFn: async () => (await api.get<{ data: Role[] }>("/roles")).data.data });

  const remove = async (r: Role) => {
    if (!(await confirm({ title: `Hapus role ${r.name}?`, confirmText: "Hapus" }))) return;
    try {
      toast.success((await api.delete(`/roles/${r.id}`)).data.message);
      qc.invalidateQueries({ queryKey: ["roles"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Role & Akses"
        description="Atur hak akses setiap role. Role Owner selalu memiliki akses penuh."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus /> Role Baru
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)
          : roles?.map((r) => (
              <Card key={r.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className={cn("flex size-10 items-center justify-center rounded-xl", r.is_owner ? "bg-primary text-primary-foreground" : "bg-primary-soft text-primary")}>
                      <ShieldCheck className="size-5" />
                    </span>
                    <div>
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{r.users_count ?? 0} pengguna</p>
                    </div>
                  </div>
                  {r.is_system && <Badge variant="muted">Bawaan</Badge>}
                </div>
                <p className="mt-4 flex-1 text-sm text-muted-foreground">{r.is_owner ? "Akses penuh ke semua modul, termasuk pengaturan toko & role." : `${r.permissions_count ?? 0} permission`}</p>
                <div className="mt-4 flex gap-2">
                  {r.is_owner ? (
                    <Button variant="outline" size="sm" disabled>
                      <Lock /> Terkunci
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditing(r);
                        setOpen(true);
                      }}
                    >
                      <Pencil /> Atur Akses
                    </Button>
                  )}
                  {!r.is_system && (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove(r)}>
                      <Trash2 /> Hapus
                    </Button>
                  )}
                </div>
              </Card>
            ))}
      </div>
      <RoleEditor role={editing} open={open} onOpenChange={setOpen} />
    </PageContainer>
  );
}
