"use client";

import { Tags } from "lucide-react";
import { CrudPage } from "@/components/crud-page";
import { Badge } from "@/components/ui/misc";
import type { Category } from "@/types";

export default function KategoriPage() {
  return (
    <CrudPage<Category>
      config={{
        title: "Kategori",
        singular: "Kategori",
        description: "Kelompokkan produk agar mudah dicari di kasir dan laporan.",
        endpoint: "categories",
        permission: "categories",
        icon: Tags,
        searchPlaceholder: "Cari kategori...",
        defaultSort: { id: "name", desc: false },
        columns: [
          { accessorKey: "name", header: "Nama", meta: { sortKey: "name" }, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
          { accessorKey: "description", header: "Deskripsi", cell: ({ row }) => <span className="text-muted-foreground">{row.original.description || "-"}</span> },
          { accessorKey: "products_count", header: "Produk", meta: { sortKey: "products_count" }, cell: ({ row }) => <Badge variant="muted">{row.original.products_count ?? 0} produk</Badge> },
        ],
        fields: [
          { name: "name", label: "Nama Kategori", required: true, placeholder: "contoh: Minuman", full: true },
          { name: "description", label: "Deskripsi", type: "textarea" },
        ],
        deleteWarning: (r) => (r.products_count ? `Kategori "${r.name}" masih dipakai ${r.products_count} produk dan tidak dapat dihapus.` : `Kategori "${r.name}" akan dihapus.`),
      }}
    />
  );
}
