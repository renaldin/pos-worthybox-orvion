"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus, Power, Trash2, Users } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select, Switch } from "@/components/ui/form";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { initials } from "@/lib/utils";
import { useAuth } from "@/stores/auth";
import type { Role, User } from "@/types";

interface FormState {
  name: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
  is_active: boolean;
  roles: string[];
}

const emptyForm: FormState = { name: "", email: "", phone: "", password: "", password_confirmation: "", is_active: true, roles: [] };

export default function UserPage() {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const canCreate = usePermission("users.create");
  const canUpdate = usePermission("users.update");
  const canDelete = usePermission("users.delete");
  const [role, setRole] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [editing, setEditing] = React.useState<User | null>(null);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState<FormState>(emptyForm);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const table = useServerTable<User>("users", "/users", { filters: { role, status }, defaultSort: { id: "name", desc: false } });
  const { data: roles } = useQuery({ queryKey: ["roles-list"], queryFn: async () => (await api.get<{ data: Role[] }>("/roles-list")).data.data });
  const assignable = (roles ?? []).filter((r) => !r.is_owner || me?.is_owner);

  const openForm = (u: User | null) => {
    setEditing(u);
    setErrors({});
    setForm(u ? { name: u.name, email: u.email, phone: u.phone ?? "", password: "", password_confirmation: "", is_active: u.is_active, roles: u.roles ?? [] } : emptyForm);
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = { ...form, phone: form.phone || null, password: form.password || null, password_confirmation: form.password_confirmation || null };
      return (editing ? await api.put(`/users/${editing.id}`, payload) : await api.post("/users", payload)).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const action = async (fn: () => Promise<{ data: { message: string; data?: { password?: string | null } } }>) => {
    try {
      const res = await fn();
      toast.success(res.data.message);
      if (res.data.data?.password) {
        await confirm({ title: "Password baru", description: <span>Berikan password ini kepada user: <code className="rounded bg-muted px-2 py-1 font-mono text-base font-bold text-foreground">{res.data.data.password}</code></span>, variant: "default", confirmText: "Sudah dicatat", cancelText: "Tutup" });
      }
      qc.invalidateQueries({ queryKey: ["users"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: ColumnDef<User, unknown>[] = [
    {
      id: "user",
      header: "Pengguna",
      meta: { sortKey: "name" },
      cell: ({ row: { original: u } }) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">{initials(u.name)}</span>
          <div>
            <p className="font-medium">
              {u.name} {u.id === me?.id && <span className="text-xs text-muted-foreground">(Anda)</span>}
            </p>
            <p className="text-xs text-muted-foreground">{u.email}</p>
          </div>
        </div>
      ),
    },
    { id: "roles", header: "Role", cell: ({ row }) => <div className="flex flex-wrap gap-1">{row.original.roles?.map((r) => <Badge key={r} variant={r === "Owner" ? "default" : "outline"}>{r}</Badge>)}</div> },
    { accessorKey: "last_login_at", header: "Login Terakhir", meta: { sortKey: "last_login_at" }, cell: ({ row }) => <span className="text-muted-foreground">{row.original.last_login_at ? formatRelative(row.original.last_login_at) : "Belum pernah"}</span> },
    { accessorKey: "is_active", header: "Status", cell: ({ row }) => (row.original.is_active ? <Badge variant="success">Aktif</Badge> : <Badge variant="muted">Nonaktif</Badge>) },
    {
      id: "a",
      header: () => <span className="sr-only">Aksi</span>,
      meta: { className: "text-right" },
      cell: ({ row: { original: u } }) => {
        const self = u.id === me?.id;
        const ownerLocked = u.roles?.includes("Owner") && !me?.is_owner;
        return (
          <div className="flex justify-end gap-1">
            {canUpdate && !ownerLocked && (
              <>
                <Button variant="ghost" size="icon-sm" onClick={() => openForm(u)} aria-label="Ubah" title="Ubah">
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Reset password"
                  aria-label="Reset password"
                  onClick={async () => (await confirm({ title: `Reset password ${u.name}?`, description: "Password baru acak akan dibuat dan semua sesi login user ini akan dikeluarkan.", confirmText: "Reset" })) && action(() => api.post(`/users/${u.id}/reset-password`))}
                >
                  <KeyRound />
                </Button>
                {!self && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title={u.is_active ? "Nonaktifkan" : "Aktifkan"}
                    aria-label={u.is_active ? "Nonaktifkan" : "Aktifkan"}
                    className={u.is_active ? "text-warning" : "text-success"}
                    onClick={async () => (await confirm({ title: `${u.is_active ? "Nonaktifkan" : "Aktifkan"} ${u.name}?`, description: u.is_active ? "User tidak dapat login sampai diaktifkan kembali." : undefined, variant: u.is_active ? "destructive" : "default" })) && action(() => api.patch(`/users/${u.id}/status`))}
                  >
                    <Power />
                  </Button>
                )}
              </>
            )}
            {canDelete && !self && !ownerLocked && (
              <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label="Hapus" onClick={async () => (await confirm({ title: `Hapus user ${u.name}?`, confirmText: "Hapus" })) && action(() => api.delete(`/users/${u.id}`))}>
                <Trash2 />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Pengguna"
        description="Kelola akun yang dapat masuk ke aplikasi beserta role-nya."
        actions={
          canCreate && (
            <Button onClick={() => openForm(null)}>
              <Plus /> Tambah Pengguna
            </Button>
          )
        }
      />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          searchPlaceholder="Cari nama / email..."
          toolbar={
            <>
              <Select value={role} onChange={(e) => setRole(e.target.value)} className="w-auto" aria-label="Filter role">
                <option value="">Semua role</option>
                {roles?.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </Select>
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter status">
                <option value="">Semua status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </Select>
            </>
          }
          empty={<EmptyState icon={Users} title="Belum ada pengguna" />}
        />
      </Card>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Ubah Pengguna" : "Tambah Pengguna"}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="user-form" loading={save.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form
          id="user-form"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Nama" htmlFor="u-name" required error={errors.name} className="sm:col-span-2">
            <Input id="u-name" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="u-email" required error={errors.email}>
            <Input id="u-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Telepon" htmlFor="u-phone" error={errors.phone}>
            <Input id="u-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label={editing ? "Password baru (opsional)" : "Password"} htmlFor="u-pass" required={!editing} error={errors.password} hint="Minimal 8 karakter, mengandung huruf & angka.">
            <Input id="u-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Field label="Konfirmasi password" htmlFor="u-pass2">
            <Input id="u-pass2" type="password" autoComplete="new-password" value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} />
          </Field>
          <Field label="Role" required error={errors.roles ?? errors["roles.0"]} className="sm:col-span-2">
            <div className="grid gap-2 sm:grid-cols-2">
              {assignable.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm hover:bg-accent has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                  <Checkbox checked={form.roles.includes(r.name)} onChange={(e) => setForm({ ...form, roles: e.target.checked ? [...form.roles, r.name] : form.roles.filter((x) => x !== r.name) })} />
                  {r.name}
                </label>
              ))}
            </div>
          </Field>
          {editing?.id !== me?.id && (
            <div className="flex items-center justify-between sm:col-span-2">
              <span className="text-sm">Akun aktif</span>
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} label="Akun aktif" />
            </div>
          )}
        </form>
      </Modal>
    </PageContainer>
  );
}
