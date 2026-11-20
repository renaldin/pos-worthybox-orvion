"use client";

import { Ruler } from "lucide-react";
import { CrudPage } from "@/components/crud-page";
import { Badge } from "@/components/ui/misc";
import type { Unit } from "@/types";

export default function SatuanPage() {
  return (
    <CrudPage<Unit>
      config={{
        title: "Satuan",
        singular: "Satuan",
        description: "Satuan jual produk seperti Pcs, Botol, Kg.",
        endpoint: "units",
        permission: "units",
        icon: Ruler,
        searchPlaceholder: "Cari satuan...",
        defaultSort: { id: "name", desc: false },
        columns: [
          { accessorKey: "name", header: "Nama", meta: { sortKey: "name" }, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
          { accessorKey: "abbreviation", header: "Singkatan", meta: { sortKey: "abbreviation" }, cell: ({ row }) => <Badge variant="outline">{row.original.abbreviation}</Badge> },
          { accessorKey: "products_count", header: "Produk", meta: { sortKey: "products_count" }, cell: ({ row }) => <span className="text-muted-foreground">{row.original.products_count ?? 0}</span> },
        ],
        fields: [
          { name: "name", label: "Nama Satuan", required: true, placeholder: "contoh: Botol" },
          { name: "abbreviation", label: "Singkatan", required: true, placeholder: "contoh: Btl" },
        ],
      }}
    />
  );
}
