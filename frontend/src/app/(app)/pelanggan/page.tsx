"use client";

import { UserSquare2 } from "lucide-react";
import { CrudPage } from "@/components/crud-page";
import { formatRupiah } from "@/lib/format";
import type { Customer } from "@/types";

export default function PelangganPage() {
  return (
    <CrudPage<Customer>
      config={{
        title: "Pelanggan",
        singular: "Pelanggan",
        description: "Data pelanggan untuk riwayat belanja dan kirim struk via WhatsApp.",
        endpoint: "customers",
        permission: "customers",
        icon: UserSquare2,
        searchPlaceholder: "Cari nama, telepon, kode...",
        defaultSort: { id: "name", desc: false },
        columns: [
          { accessorKey: "code", header: "Kode", meta: { sortKey: "code" }, cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.code}</span> },
          { accessorKey: "name", header: "Nama", meta: { sortKey: "name" }, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
          { accessorKey: "phone", header: "Telepon", cell: ({ row }) => row.original.phone || "-" },
          { accessorKey: "address", header: "Alamat", cell: ({ row }) => <span className="line-clamp-1 max-w-xs text-muted-foreground">{row.original.address || "-"}</span> },
          { accessorKey: "sales_count", header: "Transaksi", meta: { sortKey: "sales_count", className: "text-right", headerClassName: "text-right" }, cell: ({ row }) => row.original.sales_count ?? 0 },
          {
            accessorKey: "sales_sum_grand_total",
            header: "Total Belanja",
            meta: { className: "text-right tabular-nums", headerClassName: "text-right" },
            cell: ({ row }) => formatRupiah(row.original.sales_sum_grand_total ?? 0),
          },
        ],
        fields: [
          { name: "name", label: "Nama", required: true, full: true },
          { name: "phone", label: "No. Telepon / WhatsApp", type: "tel", placeholder: "08xxxxxxxxxx" },
          { name: "email", label: "Email", type: "email" },
          { name: "address", label: "Alamat", type: "textarea" },
          { name: "notes", label: "Catatan", full: true },
        ],
      }}
    />
  );
}
