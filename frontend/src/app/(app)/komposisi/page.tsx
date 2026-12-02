"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, History, Info, PackagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { IngredientQtyInput } from "@/components/ingredient-qty";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Checkbox, Field, Input, MoneyInput, Select, Switch, Textarea } from "@/components/ui/form";
import { Badge, Card, CardBody, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { conversionText, formatPackage, formatQty, formatUnitCost } from "@/lib/ingredient";
import { cn } from "@/lib/utils";
import type { BaseUnitOption, Ingredient, IngredientMovement, Supplier } from "@/types";

// ------------------------------------------------------------------ Form tambah / ubah bahan

interface FormState {
  name: string;
  unit_id: string;
  package_qty: number;
  package_price: number;
  stock: number;
  min_stock: number;
  supplier_id: string;
  notes: string;
  is_active: boolean;
}

const EMPTY: FormState = { name: "", unit_id: "", package_qty: 1, package_price: 0, stock: 0, min_stock: 0, supplier_id: "", notes: "", is_active: true };

/** Isi kemasan awal yang wajar: konversi terbesar (mis. 1 Kg = 1000 gr), atau 1. */
const defaultPackQty = (u?: BaseUnitOption) => Math.max(1, ...(u?.conversions ?? []).map((c) => c.factor));

function IngredientForm({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (v: boolean) => void; editing: Ingredient | null }) {
  const qc = useQueryClient();
  const canUnits = usePermission("units.create");
  const [form, setForm] = React.useState<FormState>(() =>
    editing
      ? {
          name: editing.name,
          unit_id: editing.unit_id ? String(editing.unit_id) : "",
          package_qty: editing.package_qty,
          package_price: editing.package_price,
          stock: editing.stock,
          min_stock: editing.min_stock,
          supplier_id: editing.supplier_id ? String(editing.supplier_id) : "",
          notes: editing.notes ?? "",
          is_active: editing.is_active,
        }
      : EMPTY,
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const { data: suppliers } = useQuery({
    queryKey: ["suppliers", "options"],
    queryFn: async () => (await api.get<{ data: Supplier[] }>("/suppliers/options")).data.data,
    enabled: open,
    retry: false,
  });
  // Satuan dasar dari master Satuan (+ konversinya, mis. Gram: gr, Ons, Kg)
  const { data: units, isLoading: unitsLoading } = useQuery({
    queryKey: ["units", "options", "base"],
    queryFn: async () => (await api.get<{ data: BaseUnitOption[] }>("/units/options", { params: { base: 1 } })).data.data,
    enabled: open,
  });
  // Bahan baru: default satuan dasar pertama yang punya konversi (mis. Gram) sampai user memilih sendiri
  const defaultUnit = !editing ? (units?.find((u) => u.conversions.length > 1) ?? units?.[0]) : undefined;
  const unitId = form.unit_id || (defaultUnit ? String(defaultUnit.id) : "");
  const unit = units?.find((u) => String(u.id) === unitId);
  const base = unit?.abbreviation ?? editing?.base_unit ?? "";
  const conversions = unit?.conversions ?? editing?.display_units;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const perUnit = form.package_qty > 0 ? form.package_price / form.package_qty : 0;

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        unit_id: unitId ? Number(unitId) : null,
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
        notes: form.notes || null,
        ...(editing ? { stock: undefined } : {}),
      };
      return (editing ? await api.put(`/ingredients/${editing.id}`, payload) : await api.post("/ingredients", payload)).data;
    },
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["ingredients"] });
      qc.invalidateQueries({ queryKey: ["ingredient-options"] });
      qc.invalidateQueries({ queryKey: ["recipes"] });
      qc.invalidateQueries({ queryKey: ["recipe"] });
      onOpenChange(false);
    },
    onError: (e) => {
      setErrors(fieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Ubah ${editing.name}` : "Tambah Bahan Komposisi"}
      description="Harga per satuan dasar (mis. per gram) dihitung otomatis dari harga kemasan."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama Bahan" htmlFor="ing-name" required error={errors.name} className="sm:col-span-2">
          <Input id="ing-name" autoFocus value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="contoh: Cabai Merah" />
        </Field>
        <Field
          label="Satuan Dasar"
          htmlFor="ing-unit"
          required
          error={errors.unit_id}
          hint={
            editing && (editing.recipes_count ?? 0) > 0
              ? "Tidak bisa diganti karena bahan sudah dipakai di resep."
              : conversions && conversions.length > 1
                ? `Input bisa memakai: ${conversions.map((c) => (c.factor === 1 ? c.abbreviation : conversionText(c, base))).join(" · ")}`
                : canUnits
                  ? "Satuan & konversi (mis. 1 Kg = 1000 gr) diatur di Master Data → Satuan."
                  : undefined
          }
          className="sm:col-span-2"
        >
          <Select
            id="ing-unit"
            value={unitId}
            disabled={unitsLoading || (!!editing && (editing.recipes_count ?? 0) > 0)}
            onChange={(e) => {
              const u = units?.find((x) => String(x.id) === e.target.value);
              setForm((f) => ({ ...f, unit_id: e.target.value, package_qty: defaultPackQty(u) }));
            }}
          >
            {!unitId && <option value="">{unitsLoading ? "Memuat satuan..." : "— Pilih satuan dasar —"}</option>}
            {units?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.abbreviation})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Isi per Kemasan" htmlFor="ing-pack" required error={errors.package_qty} hint="Contoh: beli cabai 1 kg → isi 1 kg.">
          <IngredientQtyInput key={`pack-${unitId}`} id="ing-pack" base={base} units={conversions} value={form.package_qty} onChange={(v) => set("package_qty", v)} aria-label="isi kemasan" />
        </Field>
        <Field label="Harga per Kemasan" htmlFor="ing-price" required error={errors.package_price} hint="Contoh: Rp 26.000 untuk 1 kg.">
          <MoneyInput id="ing-price" value={form.package_price} onValueChange={(v) => set("package_price", v)} />
        </Field>
        <div className="flex items-center justify-between rounded-lg bg-primary-soft px-4 py-3 text-sm sm:col-span-2">
          <span className="text-muted-foreground">Harga dasar untuk resep</span>
          <span className="text-base font-bold text-primary tabular-nums">{base ? formatUnitCost(perUnit, base) : "-"}</span>
        </div>
        {!editing && (
          <Field label="Stok Awal" htmlFor="ing-stock" error={errors.stock} hint="Tercatat di riwayat stok bahan.">
            <IngredientQtyInput key={`stock-${unitId}`} id="ing-stock" base={base} units={conversions} value={form.stock} onChange={(v) => set("stock", v)} aria-label="stok awal" />
          </Field>
        )}
        <Field label="Stok Minimum" htmlFor="ing-min" error={errors.min_stock} hint="Peringatan bila stok bahan ≤ nilai ini.">
          <IngredientQtyInput key={`min-${unitId}`} id="ing-min" base={base} units={conversions} value={form.min_stock} onChange={(v) => set("min_stock", v)} aria-label="stok minimum" />
        </Field>
        <Field label="Supplier" htmlFor="ing-supplier" error={errors.supplier_id}>
          <Select id="ing-supplier" value={form.supplier_id} onChange={(e) => set("supplier_id", e.target.value)}>
            <option value="">— Tanpa supplier —</option>
            {suppliers?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" htmlFor="ing-active">
          <div className="flex h-10 items-center gap-3">
            <Switch id="ing-active" checked={form.is_active} onCheckedChange={(v) => set("is_active", v)} label="Aktif" />
            <span className="text-sm text-muted-foreground">{form.is_active ? "Aktif (muncul di form resep)" : "Nonaktif"}</span>
          </div>
        </Field>
        <Field label="Catatan" htmlFor="ing-notes" error={errors.notes} className="sm:col-span-2">
          <Textarea id="ing-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="contoh: beli di Pasar Induk, merek X" />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Ubah stok bahan

function StockModal({ ingredient, onClose }: { ingredient: Ingredient | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [mode, setMode] = React.useState<"in" | "out" | "set">("in");
  const [qty, setQty] = React.useState(0);
  const [note, setNote] = React.useState("");
  const [updatePrice, setUpdatePrice] = React.useState(false);
  const [price, setPrice] = React.useState(ingredient?.package_price ?? 0);
  const [packQty, setPackQty] = React.useState(ingredient?.package_qty ?? 0);

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/ingredients/${ingredient!.id}/stock`, {
          mode,
          qty,
          note: note || null,
          ...(mode === "in" && updatePrice ? { package_price: price, package_qty: packQty } : {}),
        })
      ).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["ingredients"] });
      qc.invalidateQueries({ queryKey: ["ingredient-options"] });
      qc.invalidateQueries({ queryKey: ["ingredient-movements"] });
      qc.invalidateQueries({ queryKey: ["recipes"] });
      qc.invalidateQueries({ queryKey: ["recipe"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!ingredient) return null;
  const after = mode === "in" ? ingredient.stock + qty : mode === "out" ? ingredient.stock - qty : qty;
  const modes = [
    { value: "in", label: "Tambah (+)" },
    { value: "out", label: "Kurangi (−)" },
    { value: "set", label: "Atur Jadi" },
  ] as const;

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Ubah Stok ${ingredient.name}`}
      description={`Stok saat ini ${formatQty(ingredient.stock, ingredient.base_unit, ingredient.display_units)}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={after < 0 || (mode !== "set" && qty <= 0)}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Jenis perubahan stok">
          {modes.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={mode === m.value}
              onClick={() => {
                setMode(m.value);
                setQty(m.value === "set" ? ingredient.stock : 0);
              }}
              className={cn("cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition-colors", mode === m.value ? "border-primary bg-primary-soft text-primary" : "bg-card hover:bg-accent")}
            >
              {m.label}
            </button>
          ))}
        </div>
        <Field label={mode === "set" ? "Stok fisik sekarang" : "Jumlah"} htmlFor="stk-qty">
          <IngredientQtyInput key={`${mode}-${ingredient.id}`} id="stk-qty" base={ingredient.base_unit} units={ingredient.display_units} value={qty} onChange={setQty} aria-label="jumlah stok" />
        </Field>
        <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3 text-sm">
          <span className="text-muted-foreground">Stok setelah disimpan</span>
          <span className={cn("font-bold tabular-nums", after < 0 && "text-destructive")}>{formatQty(after, ingredient.base_unit, ingredient.display_units)}</span>
        </div>
        {mode === "in" && (
          <div className="space-y-3 rounded-lg border p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <Checkbox checked={updatePrice} onChange={(e) => setUpdatePrice(e.target.checked)} />
              Perbarui harga beli (harga kemasan terbaru)
            </label>
            {updatePrice && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Isi per kemasan" htmlFor="stk-pack">
                  <IngredientQtyInput id="stk-pack" base={ingredient.base_unit} units={ingredient.display_units} value={packQty} onChange={setPackQty} aria-label="isi kemasan" />
                </Field>
                <Field label="Harga per kemasan" htmlFor="stk-price" hint={`= ${formatUnitCost(packQty > 0 ? price / packQty : 0, ingredient.base_unit)}`}>
                  <MoneyInput id="stk-price" value={price} onValueChange={setPrice} />
                </Field>
              </div>
            )}
          </div>
        )}
        <Field label="Catatan" htmlFor="stk-note">
          <Input id="stk-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === "in" ? "contoh: belanja pasar" : mode === "out" ? "contoh: rusak / busuk" : "contoh: hasil hitung fisik"} />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Riwayat stok & harga bahan

function MovementsModal({ ingredient, onClose }: { ingredient: Ingredient | null; onClose: () => void }) {
  const table = useServerTable<IngredientMovement>(`ingredient-movements-${ingredient?.id ?? 0}`, `/ingredients/${ingredient?.id ?? 0}/movements`, { enabled: !!ingredient, perPage: 10 });
  if (!ingredient) return null;
  const columns: ColumnDef<IngredientMovement, unknown>[] = [
    { accessorKey: "created_at", header: "Waktu", cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.created_at)}</span> },
    { accessorKey: "type_label", header: "Jenis", cell: ({ row }) => <Badge variant={row.original.type === "price" ? "default" : row.original.qty < 0 ? "destructive" : "success"}>{row.original.type_label}</Badge> },
    {
      accessorKey: "qty",
      header: "Jumlah",
      meta: { className: "text-right tabular-nums whitespace-nowrap", headerClassName: "text-right" },
      cell: ({ row: { original: m } }) => (m.type === "price" ? "-" : <span className={m.qty < 0 ? "text-destructive" : "text-success"}>{(m.qty > 0 ? "+" : "") + formatQty(m.qty, ingredient.base_unit, ingredient.display_units)}</span>),
    },
    { accessorKey: "stock_after", header: "Stok", meta: { className: "text-right tabular-nums whitespace-nowrap", headerClassName: "text-right" }, cell: ({ row }) => formatQty(row.original.stock_after, ingredient.base_unit, ingredient.display_units) },
    { accessorKey: "cost_per_unit", header: "Harga", meta: { className: "text-right tabular-nums whitespace-nowrap", headerClassName: "text-right" }, cell: ({ row }) => formatUnitCost(row.original.cost_per_unit, ingredient.base_unit) },
    { id: "note", header: "Keterangan", cell: ({ row }) => <span className="text-muted-foreground">{[row.original.note, row.original.user?.name].filter(Boolean).join(" · ")}</span> },
  ];
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Riwayat ${ingredient.name}`} description="Semua perubahan stok dan harga bahan." size="xl">
      <DataTable columns={columns} table={table} hideSearch empty={<EmptyState icon={History} title="Belum ada riwayat" />} />
    </Modal>
  );
}

// ------------------------------------------------------------------ Halaman

export default function KomposisiPage() {
  const qc = useQueryClient();
  const canCreate = usePermission("ingredients.create");
  const canUpdate = usePermission("ingredients.update");
  const canDelete = usePermission("ingredients.delete");
  const canStock = usePermission("ingredients.stock");
  const [status, setStatus] = React.useState("");
  const [stock, setStock] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Ingredient | null>(null);
  const [stockOf, setStockOf] = React.useState<Ingredient | null>(null);
  const [historyOf, setHistoryOf] = React.useState<Ingredient | null>(null);
  const table = useServerTable<Ingredient>("ingredients", "/ingredients", { filters: { status, stock }, defaultSort: { id: "name", desc: false } });

  const remove = async (i: Ingredient) => {
    if (!(await confirm({ title: `Hapus ${i.name}?`, description: "Bahan yang masih dipakai di resep tidak dapat dihapus. Riwayat stok tetap tersimpan.", confirmText: "Hapus" }))) return;
    try {
      const res = await api.delete(`/ingredients/${i.id}`);
      toast.success(res.data.message);
      qc.invalidateQueries({ queryKey: ["ingredients"] });
      qc.invalidateQueries({ queryKey: ["ingredient-options"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: ColumnDef<Ingredient, unknown>[] = [
    {
      accessorKey: "name",
      header: "Bahan",
      meta: { sortKey: "name" },
      cell: ({ row: { original: i } }) => (
        <div>
          <p className="font-medium">
            {i.name} {!i.is_active && <Badge variant="muted">Nonaktif</Badge>}
          </p>
          <p className="text-xs text-muted-foreground">{[i.supplier?.name, i.notes].filter(Boolean).join(" · ") || "-"}</p>
        </div>
      ),
    },
    { id: "package", header: "Harga Kemasan", meta: { sortKey: "package_price", className: "whitespace-nowrap tabular-nums text-muted-foreground" }, cell: ({ row: { original: i } }) => formatPackage(i.package_qty, i.package_price, i.base_unit, i.display_units) },
    {
      accessorKey: "cost_per_unit",
      header: "Harga / Satuan",
      meta: { sortKey: "cost_per_unit", className: "text-right whitespace-nowrap", headerClassName: "text-right" },
      cell: ({ row: { original: i } }) => <span className="font-semibold text-primary tabular-nums">{formatUnitCost(i.cost_per_unit, i.base_unit)}</span>,
    },
    {
      accessorKey: "stock",
      header: "Stok",
      meta: { sortKey: "stock", className: "text-right whitespace-nowrap", headerClassName: "text-right" },
      cell: ({ row: { original: i } }) => <Badge variant={i.stock <= 0 ? "destructive" : i.is_low_stock ? "warning" : "muted"}>{formatQty(i.stock, i.base_unit, i.display_units)}</Badge>,
    },
    { accessorKey: "stock_value", header: "Nilai Stok", meta: { className: "text-right tabular-nums whitespace-nowrap", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.stock_value) },
    { accessorKey: "recipes_count", header: "Dipakai", meta: { className: "text-right", headerClassName: "text-right" }, cell: ({ row }) => <span className="text-muted-foreground">{row.original.recipes_count ?? 0} resep</span> },
    {
      id: "actions",
      header: "",
      meta: { className: "text-right whitespace-nowrap" },
      cell: ({ row: { original: i } }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canStock && (
            <Button variant="soft" size="sm" onClick={() => setStockOf(i)}>
              <PackagePlus /> Stok
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" onClick={() => setHistoryOf(i)} aria-label={`Riwayat ${i.name}`} title="Riwayat stok & harga">
            <History />
          </Button>
          {canUpdate && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setEditing(i);
                setFormOpen(true);
              }}
              aria-label={`Ubah ${i.name}`}
            >
              <Pencil />
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => remove(i)} aria-label={`Hapus ${i.name}`}>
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
        title="Data Komposisi"
        description="Daftar bahan baku sebagai dasar harga per gram/ml/pcs dan stok, dipakai oleh kalkulator resep."
        actions={
          canCreate && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus /> Tambah Bahan
            </Button>
          )
        }
      />
      <Card className="mb-4">
        <CardBody className="flex gap-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            Isi harga sesuai kemasan yang Anda beli, misalnya <b>Cabai 1 kg Rp 26.000</b> atau <b>Penyedap 100 gr Rp 4.400</b>. Sistem menghitung harga per gram
            (Rp 26/gr dan Rp 44/gr) untuk dipakai di menu <b>Resep &amp; HPP</b>. Semua perubahan stok dan harga tercatat di riwayat.
          </p>
        </CardBody>
      </Card>
      <Card>
        <DataTable
          columns={columns}
          table={table}
          searchPlaceholder="Cari bahan..."
          toolbar={
            <>
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter status">
                <option value="">Semua status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </Select>
              <Select value={stock} onChange={(e) => setStock(e.target.value)} className="w-auto" aria-label="Filter stok">
                <option value="">Semua stok</option>
                <option value="low">Stok menipis</option>
              </Select>
            </>
          }
          empty={<EmptyState icon={FlaskConical} title="Belum ada bahan" description="Tambahkan bahan baku pertama Anda, misalnya Cabai 1 kg Rp 26.000." />}
        />
      </Card>
      {formOpen && <IngredientForm key={editing?.id ?? "new"} open={formOpen} onOpenChange={setFormOpen} editing={editing} />}
      <StockModal key={stockOf?.id ?? 0} ingredient={stockOf} onClose={() => setStockOf(null)} />
      <MovementsModal ingredient={historyOf} onClose={() => setHistoryOf(null)} />
    </PageContainer>
  );
}
