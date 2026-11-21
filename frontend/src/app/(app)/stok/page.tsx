"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeftRight, X } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { ProductPicker } from "@/components/product-picker";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { Input, Select } from "@/components/ui/form";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/misc";
import { api } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Product, StockMovement } from "@/types";

const TYPES = [
  ["initial", "Stok Awal"],
  ["sale", "Penjualan"],
  ["purchase", "Pembelian"],
  ["adjustment", "Penyesuaian"],
  ["opname", "Stock Opname"],
  ["return", "Retur"],
  ["void", "Void"],
  ["production", "Produksi"],
];

export default function KartuStokPage() {
  const [product, setProduct] = React.useState<Product | null>(null);
  const [type, setType] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const table = useServerTable<StockMovement>("stock-movements", "/stock/movements", { filters: { product_id: product?.id, type, from, to }, perPage: 20 });
  const low = useQuery({ queryKey: ["stock-low"], queryFn: async () => (await api.get<{ data: Product[]; meta: { total: number } }>("/stock/low", { params: { per_page: 6 } })).data });

  const columns: ColumnDef<StockMovement, unknown>[] = [
    { accessorKey: "created_at", header: "Waktu", cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.created_at)}</span> },
    ...(!product ? [{ id: "product", header: "Produk", cell: ({ row }) => <span className="font-medium">{row.original.product?.name}</span> } as ColumnDef<StockMovement, unknown>] : []),
    { accessorKey: "type_label", header: "Jenis", cell: ({ row }) => <Badge variant="outline">{row.original.type_label}</Badge> },
    { accessorKey: "note", header: "Keterangan", cell: ({ row }) => <span className="text-muted-foreground">{row.original.note || "-"}</span> },
    {
      accessorKey: "qty",
      header: "Masuk/Keluar",
      meta: { className: "text-right tabular-nums font-semibold", headerClassName: "text-right" },
      cell: ({ row }) => <span className={cn(row.original.qty > 0 ? "text-success" : "text-destructive")}>{(row.original.qty > 0 ? "+" : "") + formatNumber(row.original.qty)}</span>,
    },
    { accessorKey: "stock_before", header: "Sebelum", meta: { className: "text-right tabular-nums text-muted-foreground", headerClassName: "text-right" } },
    { accessorKey: "stock_after", header: "Sesudah", meta: { className: "text-right tabular-nums font-medium", headerClassName: "text-right" } },
    { id: "user", header: "Oleh", cell: ({ row }) => row.original.user?.name ?? "-" },
  ];

  return (
    <PageContainer>
      <PageHeader title="Kartu Stok" description="Riwayat setiap pergerakan stok: penjualan, pembelian, penyesuaian, retur, dan void." />

      {!!low.data?.data.length && (
        <Card className="mb-6 border-warning/40">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-warning" /> Stok Menipis ({low.data.meta.total})
              </span>
            }
            action={
              <Button variant="link" size="sm" asChild>
                <Link href="/produk/?stock=low">Lihat produk</Link>
              </Button>
            }
          />
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {low.data.data.map((p) => (
              <button key={p.id} type="button" onClick={() => setProduct(p)} className="flex cursor-pointer items-center justify-between rounded-lg border p-3 text-left text-sm hover:bg-accent">
                <span className="truncate font-medium">{p.display_name}</span>
                <Badge variant={p.stock <= 0 ? "destructive" : "warning"}>
                  {p.stock} / min {p.min_stock}
                </Badge>
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          {product ? (
            <div className="flex items-center gap-3 rounded-lg bg-primary-soft px-3 py-2">
              <div>
                <p className="text-sm font-semibold text-primary">{product.display_name}</p>
                <p className="text-xs text-muted-foreground">
                  {product.sku} · stok saat ini <b>{formatNumber(product.stock)}</b>
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => setProduct(null)} aria-label="Tampilkan semua produk">
                <X />
              </Button>
            </div>
          ) : (
            <ProductPicker onSelect={setProduct} placeholder="Pilih produk untuk melihat kartu stoknya..." className="w-full lg:max-w-sm" />
          )}
          <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
            <Select value={type} onChange={(e) => setType(e.target.value)} className="w-auto" aria-label="Filter jenis">
              <option value="">Semua jenis</option>
              {TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="Dari tanggal" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="Sampai tanggal" />
          </div>
        </div>
        <DataTable columns={columns} table={table} hideSearch empty={<EmptyState icon={ArrowLeftRight} title="Belum ada pergerakan stok" />} />
      </Card>
    </PageContainer>
  );
}
