"use client";

import { useQuery } from "@tanstack/react-query";
import { PackagePlus, Plus } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { Card, EmptyState, Skeleton } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api } from "@/lib/api";
import { formatDate, formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import type { Purchase, Supplier } from "@/types";

function PurchaseDetail({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ["purchase", id],
    queryFn: async () => (await api.get<{ data: Purchase }>(`/purchases/${id}`)).data.data,
    enabled: !!id,
  });
  return (
    <Modal open={!!id} onOpenChange={(o) => !o && onClose()} title={data?.purchase_number ?? "Detail Pembelian"} description={data ? `${formatDate(data.purchase_date)} · ${data.supplier?.name ?? "Tanpa supplier"} · dicatat ${data.user?.name}` : ""} size="lg">
      {isLoading || !data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="space-y-4 text-sm">
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="py-2">Produk</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Harga Beli</th>
                <th className="py-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {data.items?.map((i) => (
                <tr key={i.id} className="border-b last:border-0">
                  <td className="py-2">
                    {i.product_name} <span className="text-xs text-muted-foreground">{i.sku}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">{formatNumber(i.qty)}</td>
                  <td className="py-2 text-right tabular-nums">{formatRupiah(i.unit_cost)}</td>
                  <td className="py-2 text-right tabular-nums">{formatRupiah(i.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ml-auto max-w-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="tabular-nums">{formatRupiah(data.subtotal)}</span>
            </div>
            {data.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Diskon</span>
                <span className="tabular-nums">-{formatRupiah(data.discount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-1 font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatRupiah(data.total)}</span>
            </div>
          </div>
          {data.supplier_invoice && <p className="text-muted-foreground">No. faktur supplier: {data.supplier_invoice}</p>}
          {data.note && <p className="rounded-lg bg-muted p-2">Catatan: {data.note}</p>}
        </div>
      )}
    </Modal>
  );
}

export default function StokMasukPage() {
  const canCreate = usePermission("purchases.create");
  const [supplierId, setSupplierId] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [detail, setDetail] = React.useState<number | null>(null);
  const table = useServerTable<Purchase>("purchases", "/purchases", { filters: { supplier_id: supplierId, from, to }, defaultSort: { id: "created_at", desc: true } });
  const { data: suppliers } = useQuery({ queryKey: ["suppliers", "options"], queryFn: async () => (await api.get<{ data: Supplier[] }>("/suppliers/options")).data.data });

  const columns: ColumnDef<Purchase, unknown>[] = [
    { accessorKey: "purchase_number", header: "No. Pembelian", meta: { sortKey: "purchase_number" }, cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.purchase_number}</span> },
    { accessorKey: "purchase_date", header: "Tanggal", meta: { sortKey: "purchase_date" }, cell: ({ row }) => formatDate(row.original.purchase_date) },
    { id: "supplier", header: "Supplier", cell: ({ row }) => row.original.supplier?.name ?? <span className="text-muted-foreground">-</span> },
    { accessorKey: "supplier_invoice", header: "No. Faktur", cell: ({ row }) => row.original.supplier_invoice ?? "-" },
    { accessorKey: "items_count", header: "Item", meta: { className: "text-right", headerClassName: "text-right" } },
    { accessorKey: "total", header: "Total", meta: { sortKey: "total", className: "text-right font-semibold tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.total) },
    { id: "user", header: "Dicatat", cell: ({ row }) => <span className="text-muted-foreground">{row.original.user?.name} · {formatDateTime(row.original.created_at)}</span> },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Stok Masuk / Pembelian"
        description="Catat barang masuk dari supplier. Stok bertambah dan harga beli diperbarui otomatis."
        actions={
          canCreate && (
            <Button asChild>
              <Link href="/stok/masuk/tambah/">
                <Plus /> Catat Pembelian
              </Link>
            </Button>
          )
        }
      />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          onRowClick={(p) => setDetail(p.id)}
          searchPlaceholder="Cari no. pembelian / faktur..."
          toolbar={
            <>
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-auto" aria-label="Filter supplier">
                <option value="">Semua supplier</option>
                {suppliers?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="Dari tanggal" />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="Sampai tanggal" />
            </>
          }
          empty={<EmptyState icon={PackagePlus} title="Belum ada pembelian" description="Catat stok masuk dari supplier di sini." />}
        />
      </Card>
      <PurchaseDetail id={detail} onClose={() => setDetail(null)} />
    </PageContainer>
  );
}
