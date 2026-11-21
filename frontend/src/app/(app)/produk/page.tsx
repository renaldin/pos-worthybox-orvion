"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet, ImageOff, Package, Pencil, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, blobErrorMessage, downloadFile, errorMessage } from "@/lib/api";
import { formatNumber, formatRupiah } from "@/lib/format";
import type { Category, Product } from "@/types";

function ImportModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const [file, setFile] = React.useState<File | null>(null);
  const [result, setResult] = React.useState<{ created: number; updated: number; failed: number; errors: { row: number; errors: string[] }[] } | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append("file", file!);
      return (await api.post("/products/import", fd, { timeout: 300000 })).data;
    },
    onSuccess: (res) => {
      setResult(res.data);
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Modal
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) {
          setFile(null);
          setResult(null);
        }
      }}
      title="Import Produk dari Excel/CSV"
      description="Produk dengan SKU yang sudah ada akan diperbarui. Stok produk lama tidak diubah."
      footer={
        <>
          <Button variant="outline" onClick={() => downloadFile("/products/import-template", {}, "template-import-produk.xlsx").catch(async (e) => toast.error(await blobErrorMessage(e)))}>
            <Download /> Unduh Template
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={!file} loading={mutation.isPending}>
            <Upload /> Import
          </Button>
        </>
      }
    >
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors hover:border-primary hover:bg-primary-soft/40">
        <FileSpreadsheet className="size-10 text-primary" strokeWidth={1.5} />
        <span className="text-sm font-medium">{file ? file.name : "Klik untuk memilih file .xlsx / .csv"}</span>
        <span className="text-xs text-muted-foreground">Kolom: sku, barcode, nama, varian, kategori, satuan, harga_beli, harga_jual, stok, stok_minimum, aktif</span>
        <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {result && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-lg bg-success-soft p-3 text-success">
              <b className="block text-xl">{result.created}</b>baru
            </div>
            <div className="rounded-lg bg-primary-soft p-3 text-primary">
              <b className="block text-xl">{result.updated}</b>diperbarui
            </div>
            <div className="rounded-lg bg-destructive-soft p-3 text-destructive">
              <b className="block text-xl">{result.failed}</b>gagal
            </div>
          </div>
          {result.errors.length > 0 && (
            <ul className="scrollbar-thin max-h-40 space-y-1 overflow-y-auto rounded-lg border p-3 text-xs">
              {result.errors.map((e) => (
                <li key={e.row}>
                  <b>Baris {e.row}:</b> {e.errors.join(" ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function ProdukPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [categoryId, setCategoryId] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [stock, setStock] = React.useState("");
  const [importOpen, setImportOpen] = React.useState(false);
  const canCreate = usePermission("products.create");
  const canUpdate = usePermission("products.update");
  const canDelete = usePermission("products.delete");
  const canImport = usePermission("products.import");
  const canExport = usePermission("products.export");
  const canCost = usePermission("products.view-cost");

  const table = useServerTable<Product>("products", "/products", { filters: { category_id: categoryId, status, stock }, defaultSort: { id: "name", desc: false } });
  const { data: categories } = useQuery({ queryKey: ["categories", "options"], queryFn: async () => (await api.get<{ data: Category[] }>("/categories/options")).data.data });

  const remove = async (p: Product) => {
    if (!(await confirm({ title: "Hapus produk?", description: `Produk "${p.display_name}" akan dihapus dari daftar. Riwayat transaksi tetap tersimpan.`, confirmText: "Hapus" }))) return;
    try {
      toast.success((await api.delete(`/products/${p.id}`)).data.message);
      qc.invalidateQueries({ queryKey: ["products"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: ColumnDef<Product, unknown>[] = [
    {
      id: "product",
      header: "Produk",
      meta: { sortKey: "name" },
      cell: ({ row: { original: p } }) => (
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
            {p.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.image_url} alt="" className="size-full object-cover" loading="lazy" />
            ) : (
              <ImageOff className="size-4 text-muted-foreground" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium">{p.display_name}</p>
            <p className="text-xs text-muted-foreground">
              <span className="font-mono">{p.sku}</span>
              {p.barcode && <> · {p.barcode}</>}
            </p>
          </div>
        </div>
      ),
    },
    { id: "category", header: "Kategori", cell: ({ row }) => row.original.category?.name ?? <span className="text-muted-foreground">-</span> },
    ...(canCost
      ? ([
          { accessorKey: "purchase_price", header: "Harga Beli", meta: { sortKey: "purchase_price", className: "text-right tabular-nums text-muted-foreground", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.purchase_price) },
        ] as ColumnDef<Product, unknown>[])
      : []),
    { accessorKey: "selling_price", header: "Harga Jual", meta: { sortKey: "selling_price", className: "text-right tabular-nums font-medium", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.selling_price) },
    {
      accessorKey: "stock",
      header: "Stok",
      meta: { sortKey: "stock", className: "text-right", headerClassName: "text-right" },
      cell: ({ row: { original: p } }) => (
        <Badge variant={p.stock <= 0 ? "destructive" : p.is_low_stock ? "warning" : "muted"}>
          {formatNumber(p.stock)} {p.unit?.abbreviation}
        </Badge>
      ),
    },
    { id: "status", header: "Status", cell: ({ row }) => (row.original.is_active ? <Badge variant="success">Aktif</Badge> : <Badge variant="muted">Nonaktif</Badge>) },
    {
      id: "actions",
      header: () => <span className="sr-only">Aksi</span>,
      meta: { className: "text-right" },
      cell: ({ row: { original: p } }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (
            <Button variant="ghost" size="icon-sm" asChild aria-label="Ubah">
              <Link href={`/produk/edit/?id=${p.id}`}>
                <Pencil />
              </Link>
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive-soft hover:text-destructive" onClick={() => remove(p)} aria-label="Hapus">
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
        title="Produk"
        description="Kelola katalog produk, harga, dan stok minimum."
        actions={
          <>
            {canImport && (
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload /> Import
              </Button>
            )}
            {canExport && (
              <Button variant="outline" onClick={() => downloadFile("/products/export", { category_id: categoryId, search: table.search }, "produk.xlsx").catch(async (e) => toast.error(await blobErrorMessage(e)))}>
                <Download /> Export
              </Button>
            )}
            {canCreate && (
              <Button asChild>
                <Link href="/produk/tambah/">
                  <Plus /> Tambah Produk
                </Link>
              </Button>
            )}
          </>
        }
      />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          searchPlaceholder="Cari nama, SKU, atau barcode..."
          onRowClick={canUpdate ? (p) => router.push(`/produk/edit/?id=${p.id}`) : undefined}
          toolbar={
            <>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-auto min-w-40" aria-label="Filter kategori">
                <option value="">Semua kategori</option>
                {categories?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter status">
                <option value="">Semua status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </Select>
              <Select value={stock} onChange={(e) => setStock(e.target.value)} className="w-auto" aria-label="Filter stok">
                <option value="">Semua stok</option>
                <option value="low">Stok menipis</option>
                <option value="out">Stok habis</option>
              </Select>
            </>
          }
          empty={
            <EmptyState
              icon={Package}
              title="Belum ada produk"
              description="Tambahkan produk satu per satu atau import dari file Excel."
              action={
                canCreate && (
                  <Button asChild>
                    <Link href="/produk/tambah/">
                      <Plus /> Tambah Produk
                    </Link>
                  </Button>
                )
              }
            />
          }
        />
      </Card>
      <ImportModal open={importOpen} onOpenChange={setImportOpen} />
    </PageContainer>
  );
}
