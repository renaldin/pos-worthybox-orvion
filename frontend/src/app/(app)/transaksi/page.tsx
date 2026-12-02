"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Eye, Printer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { SALE_STATUS_OPTIONS, SaleStatusBadge } from "@/components/sale-status";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { Input, Select } from "@/components/ui/form";
import { Card, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { printReceipt } from "@/hooks/use-print-receipt";
import { api } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import type { Sale } from "@/types";

export default function TransaksiPage() {
  const router = useRouter();
  const canAll = usePermission("sales.view-all");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [method, setMethod] = React.useState("");
  const [userId, setUserId] = React.useState("");

  const table = useServerTable<Sale>("sales", "/sales", { filters: { from, to, status, payment_method: method, user_id: userId }, defaultSort: { id: "sold_at", desc: true } });
  const { data: users } = useQuery({
    queryKey: ["users", "options"],
    queryFn: async () => (await api.get<{ data: { id: number; name: string }[] }>("/users/options")).data.data,
    enabled: canAll,
  });

  const columns: ColumnDef<Sale, unknown>[] = [
    {
      accessorKey: "invoice_number",
      header: "Invoice",
      meta: { sortKey: "invoice_number" },
      cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.invoice_number}</span>,
    },
    { accessorKey: "sold_at", header: "Waktu", meta: { sortKey: "sold_at" }, cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.sold_at)}</span> },
    { id: "cashier", header: "Kasir", cell: ({ row }) => row.original.user?.name },
    { id: "customer", header: "Pelanggan", cell: ({ row }) => row.original.customer?.name ?? <span className="text-muted-foreground">Umum</span> },
    { id: "methods", header: "Pembayaran", cell: ({ row }) => <span className="text-muted-foreground">{row.original.payment_methods?.join(", ")}</span> },
    { accessorKey: "grand_total", header: "Total", meta: { sortKey: "grand_total", className: "text-right font-semibold tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.grand_total) },
    { accessorKey: "status", header: "Status", cell: ({ row }) => <SaleStatusBadge status={row.original.status} /> },
    {
      id: "a",
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon-sm" onClick={() => printReceipt(row.original.id)} aria-label="Cetak ulang struk">
            <Printer />
          </Button>
          <Button variant="ghost" size="icon-sm" asChild aria-label="Detail">
            <Link href={`/transaksi/detail/?id=${row.original.id}`}>
              <Eye />
            </Link>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader title="Riwayat Transaksi" description={canAll ? "Semua transaksi penjualan." : "Transaksi yang Anda lakukan."} />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          searchPlaceholder="Cari invoice / pelanggan..."
          onRowClick={(s) => router.push(`/transaksi/detail/?id=${s.id}`)}
          toolbar={
            <>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="Dari tanggal" />
              <span className="text-sm text-muted-foreground">s/d</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="Sampai tanggal" />
              {canAll && (
                <Select value={userId} onChange={(e) => setUserId(e.target.value)} className="w-auto" aria-label="Filter kasir">
                  <option value="">Semua kasir</option>
                  {users?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              )}
              <Select value={method} onChange={(e) => setMethod(e.target.value)} className="w-auto" aria-label="Filter metode bayar">
                <option value="">Semua metode</option>
                <option value="cash">Tunai</option>
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer</option>
                <option value="card">Kartu</option>
              </Select>
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter status">
                <option value="">Semua status</option>
                {SALE_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </>
          }
          empty={<EmptyState icon={ClipboardList} title="Belum ada transaksi" description="Transaksi akan tampil di sini setelah checkout di halaman kasir." />}
        />
      </Card>
    </PageContainer>
  );
}
