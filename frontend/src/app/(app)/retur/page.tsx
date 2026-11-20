"use client";

import { Undo2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form";
import { Card, EmptyState } from "@/components/ui/misc";
import { formatDateTime, formatRupiah } from "@/lib/format";
import type { SaleReturn } from "@/types";

const METHOD_LABEL: Record<string, string> = { cash: "Tunai", qris: "QRIS", transfer: "Transfer", card: "Kartu" };

export default function ReturPage() {
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const table = useServerTable<SaleReturn>("returns", "/returns", { filters: { from, to }, defaultSort: { id: "returned_at", desc: true } });

  const columns: ColumnDef<SaleReturn, unknown>[] = [
    { accessorKey: "return_number", header: "No. Retur", cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.return_number}</span> },
    { accessorKey: "returned_at", header: "Waktu", meta: { sortKey: "returned_at" }, cell: ({ row }) => formatDateTime(row.original.returned_at) },
    {
      id: "sale",
      header: "Invoice",
      cell: ({ row }) =>
        row.original.sale && (
          <Link href={`/transaksi/detail/?id=${row.original.sale.id}`} className="font-mono text-xs text-primary hover:underline">
            {row.original.sale.invoice_number}
          </Link>
        ),
    },
    { id: "items", header: "Item", cell: ({ row }) => <span className="text-muted-foreground">{row.original.items?.map((i) => `${i.product_name} ×${i.qty}`).join(", ")}</span> },
    { accessorKey: "reason", header: "Alasan", cell: ({ row }) => <span className="line-clamp-1 max-w-56">{row.original.reason}</span> },
    { id: "by", header: "Oleh", cell: ({ row }) => row.original.user?.name },
    { accessorKey: "refund_method", header: "Refund", cell: ({ row }) => METHOD_LABEL[row.original.refund_method] },
    { accessorKey: "total_refund", header: "Nominal", meta: { sortKey: "total_refund", className: "text-right font-semibold tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.total_refund) },
  ];

  return (
    <PageContainer>
      <PageHeader title="Retur Penjualan" description="Riwayat retur. Untuk membuat retur, buka detail transaksi lalu klik tombol Retur." />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          searchPlaceholder="Cari no. retur / invoice..."
          toolbar={
            <>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="Dari tanggal" />
              <span className="text-sm text-muted-foreground">s/d</span>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="Sampai tanggal" />
            </>
          }
          empty={<EmptyState icon={Undo2} title="Belum ada retur" />}
        />
      </Card>
    </PageContainer>
  );
}
