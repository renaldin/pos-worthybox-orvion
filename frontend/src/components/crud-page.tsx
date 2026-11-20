"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Card, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";

export interface CrudField {
  name: string;
  label: string;
  type?: "text" | "email" | "tel" | "textarea";
  required?: boolean;
  placeholder?: string;
  hint?: string;
  full?: boolean;
}

export interface CrudConfig<T extends { id: number }> {
  title: string;
  singular: string;
  description: string;
  endpoint: string;
  permission: string; // prefix: "categories"
  icon: LucideIcon;
  columns: ColumnDef<T, unknown>[];
  fields: CrudField[];
  searchPlaceholder?: string;
  defaultSort?: { id: string; desc: boolean };
  deleteWarning?: (row: T) => string;
}

export function CrudPage<T extends { id: number }>({ config }: { config: CrudConfig<T> }) {
  const qc = useQueryClient();
  const table = useServerTable<T>(config.endpoint, `/${config.endpoint}`, { defaultSort: config.defaultSort });
  const canCreate = usePermission(`${config.permission}.create`);
  const canUpdate = usePermission(`${config.permission}.update`);
  const canDelete = usePermission(`${config.permission}.delete`);
  const [editing, setEditing] = React.useState<T | null>(null);
  const [open, setOpen] = React.useState(false);

  const form = useForm<Record<string, string>>();

  const openForm = (row: T | null) => {
    setEditing(row);
    const values: Record<string, string> = {};
    config.fields.forEach((f) => (values[f.name] = row ? String((row as Record<string, unknown>)[f.name] ?? "") : ""));
    form.reset(values);
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      const payload = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v === "" ? null : v]));
      return editing ? api.put(`/${config.endpoint}/${editing.id}`, payload) : api.post(`/${config.endpoint}`, payload);
    },
    onSuccess: (res) => {
      toast.success(res.data.message);
      setOpen(false);
      qc.invalidateQueries({ queryKey: [config.endpoint] });
    },
    onError: (e) => {
      const errs = fieldErrors(e);
      Object.entries(errs).forEach(([k, msg]) => form.setError(k, { message: msg }));
      if (!Object.keys(errs).length) toast.error(errorMessage(e));
    },
  });

  const remove = async (row: T) => {
    const ok = await confirm({
      title: `Hapus ${config.singular.toLowerCase()}?`,
      description: config.deleteWarning?.(row) ?? "Data yang dihapus tidak akan tampil lagi di daftar.",
      confirmText: "Hapus",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/${config.endpoint}/${row.id}`);
      toast.success(res.data.message);
      qc.invalidateQueries({ queryKey: [config.endpoint] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: ColumnDef<T, unknown>[] = [
    ...config.columns,
    {
      id: "actions",
      header: () => <span className="sr-only">Aksi</span>,
      meta: { className: "text-right w-24" },
      cell: ({ row }) => (
        <div className="flex justify-end gap-1">
          {canUpdate && (
            <Button variant="ghost" size="icon-sm" onClick={() => openForm(row.original)} aria-label="Ubah">
              <Pencil />
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive-soft hover:text-destructive" onClick={() => remove(row.original)} aria-label="Hapus">
              <Trash2 />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          canCreate && (
            <Button onClick={() => openForm(null)}>
              <Plus /> Tambah {config.singular}
            </Button>
          )
        }
      />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          searchPlaceholder={config.searchPlaceholder}
          empty={
            <EmptyState
              icon={config.icon}
              title={table.search ? "Tidak ditemukan" : `Belum ada ${config.singular.toLowerCase()}`}
              description={table.search ? `Tidak ada hasil untuk "${table.search}".` : `Tambahkan ${config.singular.toLowerCase()} pertama Anda.`}
              action={
                canCreate && !table.search ? (
                  <Button onClick={() => openForm(null)}>
                    <Plus /> Tambah {config.singular}
                  </Button>
                ) : undefined
              }
            />
          }
        />
      </Card>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? `Ubah ${config.singular}` : `Tambah ${config.singular}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="crud-form" loading={save.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="crud-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          {config.fields.map((f, i) => {
            const err = form.formState.errors[f.name]?.message as string | undefined;
            const reg = form.register(f.name, { required: f.required ? `${f.label} wajib diisi.` : false });
            return (
              <Field key={f.name} label={f.label} htmlFor={`f-${f.name}`} required={f.required} error={err} hint={f.hint} className={f.full || f.type === "textarea" ? "sm:col-span-2" : ""}>
                {f.type === "textarea" ? (
                  <Textarea id={`f-${f.name}`} placeholder={f.placeholder} aria-invalid={!!err} {...reg} />
                ) : (
                  <Input id={`f-${f.name}`} type={f.type ?? "text"} placeholder={f.placeholder} autoFocus={i === 0} aria-invalid={!!err} {...reg} />
                )}
              </Field>
            );
          })}
        </form>
      </Modal>
    </PageContainer>
  );
}
