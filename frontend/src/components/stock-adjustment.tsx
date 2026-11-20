"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, PackageSearch, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { ProductPicker } from "@/components/product-picker";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader, EmptyState, Skeleton } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Category, Product, StockAdjustment } from "@/types";

interface Line {
  product: Product;
  value: number; // penyesuaian: qty bertanda; opname: stok fisik
}

const REASONS_ADJ = ["Barang rusak", "Barang kedaluwarsa", "Barang hilang", "Koreksi input", "Pemakaian sendiri", "Bonus dari supplier"];

function AdjustmentDetail({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data } = useQuery({
    queryKey: ["stock-adjustment", id],
    queryFn: async () => (await api.get<{ data: StockAdjustment }>(`/stock/adjustments/${id}`)).data.data,
    enabled: !!id,
  });
  return (
    <Modal open={!!id} onOpenChange={(o) => !o && onClose()} title={data?.number ?? "Detail"} description={data ? `${data.type_label} · ${formatDateTime(data.adjusted_at)} · ${data.user?.name}` : ""} size="lg">
      {!data ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-3 text-sm">
          <p>
            <b>Alasan:</b> {data.reason}
          </p>
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="py-2">Produk</th>
                <th className="py-2 text-right">Sistem</th>
                <th className="py-2 text-right">Aktual</th>
                <th className="py-2 text-right">Selisih</th>
              </tr>
            </thead>
            <tbody>
              {data.items?.map((i) => (
                <tr key={i.id} className="border-b last:border-0">
                  <td className="py-2">{i.product_name}</td>
                  <td className="py-2 text-right tabular-nums">{i.system_qty}</td>
                  <td className="py-2 text-right tabular-nums">{i.actual_qty}</td>
                  <td className={cn("py-2 text-right font-semibold tabular-nums", i.difference > 0 ? "text-success" : i.difference < 0 ? "text-destructive" : "")}>{i.difference > 0 ? `+${i.difference}` : i.difference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

/** Halaman Penyesuaian Stok & Stock Opname (mode berbeda, komponen sama). */
export function StockAdjustmentPage({ mode }: { mode: "adjustment" | "opname" }) {
  const opname = mode === "opname";
  const qc = useQueryClient();
  const canCreate = usePermission(opname ? "stock.opname" : "stock.adjust");
  const [lines, setLines] = React.useState<Line[]>([]);
  const [reason, setReason] = React.useState(opname ? `Stock opname ${new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" })}` : "");
  const [note, setNote] = React.useState("");
  const [detail, setDetail] = React.useState<number | null>(null);
  const [loadCat, setLoadCat] = React.useState("");
  const table = useServerTable<StockAdjustment>("stock-adjustments", "/stock/adjustments", { filters: { type: mode }, defaultSort: { id: "adjusted_at", desc: true } });
  const { data: categories } = useQuery({ queryKey: ["categories", "options"], queryFn: async () => (await api.get<{ data: Category[] }>("/categories/options")).data.data, enabled: opname });

  const addProduct = (p: Product) => setLines((ls) => (ls.some((l) => l.product.id === p.id) ? ls : [...ls, { product: p, value: opname ? p.stock : 0 }]));

  const loadCategory = async () => {
    try {
      const res = await api.get<{ data: Product[] }>("/products", { params: { category_id: loadCat || undefined, per_page: 100, status: "active", sort: "name", direction: "asc" } });
      res.data.data.forEach(addProduct);
      toast.success(`${res.data.data.length} produk dimuat.`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.post(opname ? "/stock/opnames" : "/stock/adjustments", {
          reason,
          note: note || null,
          items: lines.map((l) => (opname ? { product_id: l.product.id, actual_qty: l.value } : { product_id: l.product.id, qty: l.value })),
        })
      ).data,
    onSuccess: (res) => {
      toast.success(res.message);
      setLines([]);
      setNote("");
      if (!opname) setReason("");
      qc.invalidateQueries({ queryKey: ["stock-adjustments"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["stock-movements"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const validLines = opname ? lines : lines.filter((l) => l.value !== 0);
  const changed = opname ? lines.filter((l) => l.value !== l.product.stock).length : validLines.length;

  const submit = async () => {
    if (!reason.trim()) return toast.error("Alasan wajib diisi.");
    if (lines.some((l) => !opname && l.product.stock + l.value < 0)) return toast.error("Penyesuaian membuat stok menjadi minus.");
    if (await confirm({ title: opname ? "Simpan hasil stock opname?" : "Simpan penyesuaian stok?", description: `${changed} produk akan berubah stoknya. Perubahan tercatat di kartu stok dan log aktivitas.`, variant: "default", confirmText: "Simpan" }))
      save.mutate();
  };

  const columns: ColumnDef<StockAdjustment, unknown>[] = [
    { accessorKey: "number", header: "Nomor", meta: { sortKey: "number" }, cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.number}</span> },
    { accessorKey: "adjusted_at", header: "Waktu", meta: { sortKey: "adjusted_at" }, cell: ({ row }) => formatDateTime(row.original.adjusted_at) },
    { accessorKey: "reason", header: "Alasan" },
    { accessorKey: "items_count", header: "Produk", meta: { className: "text-right", headerClassName: "text-right" } },
    { id: "user", header: "Oleh", cell: ({ row }) => row.original.user?.name },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={opname ? "Stock Opname" : "Penyesuaian Stok"}
        description={opname ? "Cocokkan stok sistem dengan hasil hitung fisik di gudang/toko." : "Tambah atau kurangi stok secara manual dengan alasan yang jelas."}
      />
      {canCreate && (
        <Card className="mb-6">
          <CardHeader title={opname ? "Input Hasil Hitung Fisik" : "Penyesuaian Baru"} />
          <div className="flex flex-col gap-2 border-b p-4 md:flex-row">
            <ProductPicker onSelect={addProduct} excludeIds={lines.map((l) => l.product.id)} className="flex-1" />
            {opname && (
              <div className="flex gap-2">
                <Select value={loadCat} onChange={(e) => setLoadCat(e.target.value)} className="w-auto" aria-label="Kategori untuk dimuat">
                  <option value="">Semua kategori</option>
                  {categories?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Button variant="outline" onClick={loadCategory}>
                  Muat Produk
                </Button>
              </div>
            )}
          </div>
          {lines.length === 0 ? (
            <EmptyState icon={PackageSearch} title="Belum ada produk dipilih" description={opname ? "Pilih produk atau muat per kategori, lalu isi stok fisik." : "Pilih produk yang akan disesuaikan stoknya."} className="py-10" />
          ) : (
            <div className="scrollbar-thin max-h-[28rem] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-3">Produk</th>
                    <th className="px-2 py-3 text-right">Stok Sistem</th>
                    <th className="w-36 px-2 py-3 text-right">{opname ? "Stok Fisik" : "Tambah (+) / Kurang (−)"}</th>
                    <th className="px-2 py-3 text-right">{opname ? "Selisih" : "Stok Baru"}</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const after = opname ? l.value : l.product.stock + l.value;
                    const diff = after - l.product.stock;
                    return (
                      <tr key={l.product.id} className="border-b last:border-0">
                        <td className="px-4 py-2">
                          <p className="font-medium">{l.product.display_name}</p>
                          <p className="text-xs text-muted-foreground">{l.product.sku}</p>
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatNumber(l.product.stock)}</td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={opname ? 0 : undefined}
                            value={l.value}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => setLines((ls) => ls.map((x) => (x.product.id === l.product.id ? { ...x, value: Number(e.target.value) || 0 } : x)))}
                            className="h-9 text-right"
                            aria-label={`Nilai ${l.product.display_name}`}
                          />
                        </td>
                        <td className={cn("px-2 py-2 text-right font-semibold tabular-nums", after < 0 && "text-destructive")}>
                          {opname ? (
                            <Badge variant={diff === 0 ? "muted" : diff > 0 ? "success" : "destructive"}>{diff > 0 ? `+${diff}` : diff}</Badge>
                          ) : (
                            formatNumber(after)
                          )}
                        </td>
                        <td className="pr-3">
                          <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => setLines((ls) => ls.filter((x) => x.product.id !== l.product.id))} aria-label="Hapus">
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <CardBody className="grid gap-4 border-t md:grid-cols-[1fr_1fr_auto] md:items-end">
            <Field label="Alasan" htmlFor="adj-reason" required>
              <Input id="adj-reason" list="adj-reasons" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="contoh: Barang rusak" />
              {!opname && (
                <datalist id="adj-reasons">
                  {REASONS_ADJ.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              )}
            </Field>
            <Field label="Catatan" htmlFor="adj-note">
              <Textarea id="adj-note" rows={1} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-10" />
            </Field>
            <Button size="lg" onClick={submit} disabled={!validLines.length} loading={save.isPending}>
              <Save /> Simpan ({changed})
            </Button>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title={opname ? "Riwayat Stock Opname" : "Riwayat Penyesuaian"} />
        <DataTable columns={columns} table={table} onRowClick={(a) => setDetail(a.id)} searchPlaceholder="Cari nomor / alasan..." empty={<EmptyState icon={opname ? ClipboardCheck : SlidersHorizontal} title="Belum ada riwayat" />} />
      </Card>
      <AdjustmentDetail id={detail} onClose={() => setDetail(null)} />
    </PageContainer>
  );
}
