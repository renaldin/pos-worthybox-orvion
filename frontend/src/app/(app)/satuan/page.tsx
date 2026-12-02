"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, Pencil, Plus, Ruler, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Field, Input, NumberStepper, Select } from "@/components/ui/form";
import { Badge, Card, CardBody, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { conversionText } from "@/lib/ingredient";
import { cn } from "@/lib/utils";
import type { Unit } from "@/types";

// ------------------------------------------------------------------ Form satuan

function UnitForm({ editing, onClose }: { editing: Unit | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = React.useState(editing?.name ?? "");
  const [abbr, setAbbr] = React.useState(editing?.abbreviation ?? "");
  const [type, setType] = React.useState<"base" | "derived">(editing?.base_unit_id ? "derived" : "base");
  const [baseId, setBaseId] = React.useState(editing?.base_unit_id ? String(editing.base_unit_id) : "");
  const [factor, setFactor] = React.useState(editing?.base_unit_id ? editing.factor : 1000);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // Pilihan satuan dasar (tidak termasuk dirinya sendiri)
  const { data: options } = useQuery({
    queryKey: ["units", "options"],
    queryFn: async () => (await api.get<{ data: Unit[] }>("/units/options")).data.data,
  });
  const bases = (options ?? []).filter((u) => u.base_unit_id === null && u.id !== editing?.id);
  const base = bases.find((u) => String(u.id) === baseId);
  // Satuan dasar yang punya turunan / dipakai bahan tidak boleh diubah menjadi turunan
  const lockBase = !!editing && editing.base_unit_id === null && ((editing.derived_count ?? 0) > 0 || (editing.ingredients_count ?? 0) > 0);

  const save = useMutation({
    mutationFn: async () => {
      const payload = { name, abbreviation: abbr, base_unit_id: type === "derived" && baseId ? Number(baseId) : null, factor: type === "derived" ? factor : 1 };
      return (editing ? await api.put(`/units/${editing.id}`, payload) : await api.post("/units", payload)).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["units"] });
      qc.invalidateQueries({ queryKey: ["ingredients"] });
      qc.invalidateQueries({ queryKey: ["ingredient-options"] });
      onClose();
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? `Ubah Satuan ${editing.name}` : "Tambah Satuan"}
      description="Satuan dipakai di produk dan Data Komposisi."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            Simpan
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Satuan" htmlFor="u-name" required error={errors.name}>
            <Input id="u-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="contoh: Kilogram" />
          </Field>
          <Field label="Singkatan" htmlFor="u-abbr" required error={errors.abbreviation}>
            <Input id="u-abbr" value={abbr} onChange={(e) => setAbbr(e.target.value)} placeholder="contoh: Kg" maxLength={20} />
          </Field>
        </div>

        <Field label="Jenis Satuan" error={errors.base_unit_id}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Jenis satuan">
            {(
              [
                { value: "base", label: "Satuan dasar", hint: "Berdiri sendiri, mis. Gram, Pcs, Botol" },
                { value: "derived", label: "Turunan / konversi", hint: "Kelipatan satuan dasar, mis. Kg = 1000 gr" },
              ] as const
            ).map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={type === t.value}
                disabled={t.value === "derived" && lockBase}
                onClick={() => setType(t.value)}
                className={cn(
                  "cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  type === t.value ? "border-primary bg-primary-soft" : "bg-card hover:bg-accent",
                )}
              >
                <span className={cn("block text-sm font-medium", type === t.value && "text-primary")}>{t.label}</span>
                <span className="block text-xs text-muted-foreground">{t.hint}</span>
              </button>
            ))}
          </div>
          {lockBase && <p className="mt-1.5 text-xs text-muted-foreground">Satuan ini sudah punya turunan atau dipakai bahan komposisi, jadi tetap sebagai satuan dasar.</p>}
        </Field>

        {type === "derived" && (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Satuan dasar" htmlFor="u-base" required error={errors.base_unit_id}>
                <Select id="u-base" value={baseId} onChange={(e) => setBaseId(e.target.value)}>
                  <option value="">— Pilih —</option>
                  {bases.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.abbreviation})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={`Isi 1 ${abbr || "satuan ini"}`} htmlFor="u-factor" required error={errors.factor}>
                <NumberStepper id="u-factor" min={0.0001} decimals={4} value={factor} onChange={setFactor} suffix={base?.abbreviation} aria-label="nilai konversi" />
              </Field>
            </div>
            {base && factor > 0 && (
              <p className="rounded-lg bg-primary-soft px-3 py-2 text-sm font-medium text-primary">
                {conversionText({ abbreviation: abbr || name || "?", factor }, base.abbreviation)}
              </p>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ Halaman

export default function SatuanPage() {
  const qc = useQueryClient();
  const canCreate = usePermission("units.create");
  const canUpdate = usePermission("units.update");
  const canDelete = usePermission("units.delete");
  const [type, setType] = React.useState("");
  const [form, setForm] = React.useState<{ open: boolean; editing: Unit | null }>({ open: false, editing: null });
  const table = useServerTable<Unit>("units", "/units", { filters: { type }, defaultSort: { id: "name", desc: false } });

  const remove = async (u: Unit) => {
    if (!(await confirm({ title: `Hapus satuan ${u.name}?`, description: "Satuan yang masih dipakai produk, bahan komposisi, atau punya satuan turunan tidak dapat dihapus.", confirmText: "Hapus" }))) return;
    try {
      const res = await api.delete(`/units/${u.id}`);
      toast.success(res.data.message);
      qc.invalidateQueries({ queryKey: ["units"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: ColumnDef<Unit, unknown>[] = [
    { accessorKey: "name", header: "Nama", meta: { sortKey: "name" }, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { accessorKey: "abbreviation", header: "Singkatan", meta: { sortKey: "abbreviation" }, cell: ({ row }) => <Badge variant="outline">{row.original.abbreviation}</Badge> },
    {
      id: "type",
      header: "Jenis / Konversi",
      cell: ({ row: { original: u } }) =>
        u.base_unit_id && u.base ? (
          <span className="text-sm">
            <Badge variant="default" className="mr-2">
              Turunan
            </Badge>
            {conversionText(u, u.base.abbreviation)}
          </span>
        ) : (
          <Badge variant="muted">Satuan dasar</Badge>
        ),
    },
    {
      id: "usage",
      header: "Dipakai",
      cell: ({ row: { original: u } }) => (
        <span className="text-xs text-muted-foreground">
          {[`${u.products_count ?? 0} produk`, `${u.ingredients_count ?? 0} bahan`, u.derived_count ? `${u.derived_count} turunan` : null].filter(Boolean).join(" · ")}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      meta: { className: "text-right whitespace-nowrap" },
      cell: ({ row: { original: u } }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (
            <Button variant="ghost" size="icon-sm" onClick={() => setForm({ open: true, editing: u })} aria-label={`Ubah ${u.name}`}>
              <Pencil />
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => remove(u)} aria-label={`Hapus ${u.name}`}>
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
        title="Satuan"
        description="Master satuan untuk produk dan Data Komposisi, termasuk konversi (mis. 1 Kg = 1000 gr)."
        actions={
          canCreate && (
            <Button onClick={() => setForm({ open: true, editing: null })}>
              <Plus /> Tambah Satuan
            </Button>
          )
        }
      />
      <Card className="mb-4">
        <CardBody className="flex gap-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            <b>Satuan dasar</b> berdiri sendiri (Gram, Mililiter, Pcs, Botol). <b>Satuan turunan</b> adalah kelipatan satuan dasar, mis. <b>Kilogram = 1000 Gram</b>,{" "}
            <b>Liter = 1000 Mililiter</b>, <b>Lusin = 12 Pcs</b>. Di Data Komposisi, bahan memakai satuan dasar dan jumlahnya bisa diisi dengan satuan turunannya.
          </p>
        </CardBody>
      </Card>
      <Card>
        <DataTable
          columns={columns}
          table={table}
          onRowClick={canUpdate ? (u) => setForm({ open: true, editing: u }) : undefined}
          searchPlaceholder="Cari satuan..."
          toolbar={
            <Select value={type} onChange={(e) => setType(e.target.value)} className="w-auto" aria-label="Filter jenis">
              <option value="">Semua jenis</option>
              <option value="base">Satuan dasar</option>
              <option value="derived">Turunan / konversi</option>
            </Select>
          }
          empty={<EmptyState icon={Ruler} title="Belum ada satuan" description="Tambahkan satuan pertama, mis. Gram atau Pcs." />}
        />
      </Card>
      {form.open && <UnitForm key={form.editing?.id ?? "new"} editing={form.editing} onClose={() => setForm({ open: false, editing: null })} />}
    </PageContainer>
  );
}
