"use client";

import { Truck } from "lucide-react";
import { CrudPage } from "@/components/crud-page";
import type { Supplier } from "@/types";

export default function SupplierPage() {
  return (
    <CrudPage<Supplier>
      config={{
        title: "Supplier",
        singular: "Supplier",
        description: "Pemasok barang untuk pencatatan stok masuk / pembelian.",
        endpoint: "suppliers",
        permission: "suppliers",
        icon: Truck,
        searchPlaceholder: "Cari supplier...",
        defaultSort: { id: "name", desc: false },
        columns: [
          { accessorKey: "name", header: "Nama", meta: { sortKey: "name" }, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
          { accessorKey: "contact_person", header: "Kontak", meta: { sortKey: "contact_person" }, cell: ({ row }) => row.original.contact_person || "-" },
          { accessorKey: "phone", header: "Telepon", cell: ({ row }) => row.original.phone || "-" },
          { accessorKey: "address", header: "Alamat", cell: ({ row }) => <span className="line-clamp-1 max-w-xs text-muted-foreground">{row.original.address || "-"}</span> },
          { accessorKey: "purchases_count", header: "Pembelian", meta: { sortKey: "purchases_count", className: "text-right", headerClassName: "text-right" }, cell: ({ row }) => row.original.purchases_count ?? 0 },
        ],
        fields: [
          { name: "name", label: "Nama Supplier", required: true, full: true },
          { name: "contact_person", label: "Nama Kontak" },
          { name: "phone", label: "Telepon", type: "tel" },
          { name: "email", label: "Email", type: "email", full: true },
          { name: "address", label: "Alamat", type: "textarea" },
          { name: "notes", label: "Catatan", full: true },
        ],
      }}
    />
  );
}
