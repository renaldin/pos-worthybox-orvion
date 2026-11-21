"use client";

import { useRouter } from "next/navigation";
import { ChefHat, Factory, FileClock, FlaskConical } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { MarginBadge, RecipeLogDetail, SnapshotTable } from "@/components/recipe-log-view";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Production, RecipeLog, RecipeSummary } from "@/types";

function ProductsTab() {
  const router = useRouter();
  const [recipe, setRecipe] = React.useState("");
  const table = useServerTable<RecipeSummary>("recipes", "/recipes", { filters: { recipe }, defaultSort: { id: "name", desc: false } });
  const columns: ColumnDef<RecipeSummary, unknown>[] = [
    {
      accessorKey: "name",
      header: "Produk",
      meta: { sortKey: "name" },
      cell: ({ row: { original: p } }) => (
        <div>
          <p className="font-medium">{p.name}</p>
          <p className="font-mono text-xs text-muted-foreground">{p.sku}</p>
        </div>
      ),
    },
    {
      id: "recipe",
      header: "Resep",
      cell: ({ row: { original: p } }) =>
        p.has_recipe ? (
          <Badge variant="default">
            v{p.version} · {p.items_count} bahan
          </Badge>
        ) : (
          <Badge variant="muted">Belum ada</Badge>
        ),
    },
    { accessorKey: "unit_cost", header: "HPP / Unit", meta: { className: "text-right tabular-nums font-semibold", headerClassName: "text-right" }, cell: ({ row }) => (row.original.unit_cost === null ? "-" : formatRupiah(row.original.unit_cost)) },
    { accessorKey: "selling_price", header: "Harga Jual", meta: { sortKey: "selling_price", className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.selling_price) },
    { accessorKey: "margin", header: "Margin", meta: { className: "text-right", headerClassName: "text-right" }, cell: ({ row }) => <MarginBadge margin={row.original.margin} /> },
    {
      accessorKey: "max_output",
      header: "Bisa Dibuat",
      meta: { className: "text-right tabular-nums", headerClassName: "text-right" },
      cell: ({ row: { original: p } }) => (p.max_output === null ? "-" : <span className={cn(p.max_output === 0 && "text-destructive")}>{formatNumber(p.max_output)} {p.unit ?? "unit"}</span>),
    },
    { accessorKey: "recipe_updated_at", header: "Diubah", cell: ({ row: { original: p } }) => (p.recipe_updated_at ? <span className="text-xs text-muted-foreground">{formatDateTime(p.recipe_updated_at)}</span> : "-") },
  ];
  return (
    <DataTable
      columns={columns}
      table={table}
      onRowClick={(p) => router.push(`/resep/detail/?id=${p.id}`)}
      searchPlaceholder="Cari produk..."
      toolbar={
        <Select value={recipe} onChange={(e) => setRecipe(e.target.value)} className="w-auto" aria-label="Filter resep">
          <option value="">Semua produk</option>
          <option value="yes">Sudah ada resep</option>
          <option value="no">Belum ada resep</option>
        </Select>
      }
      empty={<EmptyState icon={ChefHat} title="Tidak ada produk" />}
    />
  );
}

function LogsTab() {
  const [action, setAction] = React.useState("");
  const [detail, setDetail] = React.useState<RecipeLog | null>(null);
  const table = useServerTable<RecipeLog>("recipe-logs", "/recipe-logs", { filters: { action } });
  const columns: ColumnDef<RecipeLog, unknown>[] = [
    { accessorKey: "created_at", header: "Waktu", cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.created_at)}</span> },
    { id: "product", header: "Produk", cell: ({ row }) => row.original.product?.name ?? row.original.snapshot.product_name ?? "-" },
    { accessorKey: "version", header: "Versi", cell: ({ row }) => <span className="font-mono">v{row.original.version}</span> },
    {
      accessorKey: "action_label",
      header: "Aksi",
      cell: ({ row: { original: l } }) => <Badge variant={l.action === "deleted" ? "destructive" : l.action === "restored" ? "warning" : l.action === "created" ? "success" : "default"}>{l.action_label}</Badge>,
    },
    { id: "items", header: "Bahan", cell: ({ row }) => <span className="text-muted-foreground">{row.original.snapshot.items.length} bahan</span> },
    { accessorKey: "unit_cost", header: "HPP / Unit", meta: { className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.unit_cost) },
    { id: "user", header: "Oleh", cell: ({ row }) => row.original.user?.name ?? "-" },
  ];
  return (
    <>
      <DataTable
        columns={columns}
        table={table}
        onRowClick={setDetail}
        searchPlaceholder="Cari nama produk..."
        toolbar={
          <Select value={action} onChange={(e) => setAction(e.target.value)} className="w-auto" aria-label="Filter aksi">
            <option value="">Semua aksi</option>
            <option value="created">Dibuat</option>
            <option value="updated">Diubah</option>
            <option value="restored">Dipulihkan</option>
            <option value="deleted">Dihapus</option>
          </Select>
        }
        empty={<EmptyState icon={FileClock} title="Belum ada log resep" description="Setiap kali resep disimpan, versinya tercatat di sini." />}
      />
      <Modal
        open={!!detail}
        onOpenChange={() => setDetail(null)}
        title={detail ? `${detail.product?.name ?? detail.snapshot.product_name} · v${detail.version}` : ""}
        size="lg"
        footer={
          detail && (
            <Button asChild variant="outline">
              <Link href={`/resep/detail/?id=${detail.product_id}`}>Buka resep produk</Link>
            </Button>
          )
        }
      >
        {detail && <RecipeLogDetail log={detail} />}
      </Modal>
    </>
  );
}

function ProductionsTab() {
  const [detail, setDetail] = React.useState<Production | null>(null);
  const table = useServerTable<Production>("productions", "/productions");
  const columns: ColumnDef<Production, unknown>[] = [
    { accessorKey: "number", header: "Nomor", cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.number}</span> },
    { accessorKey: "produced_at", header: "Waktu", cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.produced_at)}</span> },
    { id: "product", header: "Produk", cell: ({ row }) => row.original.product?.name ?? "-" },
    { accessorKey: "qty", header: "Jumlah", meta: { className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatNumber(row.original.qty) },
    { accessorKey: "total_cost", header: "Biaya Bahan", meta: { className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.total_cost) },
    { accessorKey: "unit_cost", header: "HPP / Unit", meta: { className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.unit_cost) },
    { id: "user", header: "Oleh", cell: ({ row }) => row.original.user?.name ?? "-" },
  ];
  return (
    <>
      <DataTable columns={columns} table={table} onRowClick={setDetail} searchPlaceholder="Cari nomor / produk..." empty={<EmptyState icon={Factory} title="Belum ada produksi" />} />
      <Modal open={!!detail} onOpenChange={() => setDetail(null)} title={detail?.number ?? ""} description={detail ? `${detail.product?.name} · ${formatNumber(detail.qty)} unit · resep v${detail.recipe_version}` : ""} size="lg">
        {detail && (
          <div className="space-y-3 text-sm">
            <SnapshotTable items={detail.snapshot.items} />
            <p className="text-right font-semibold">Total biaya bahan: {formatRupiah(detail.total_cost)}</p>
            {detail.note && <p className="text-muted-foreground">Catatan: {detail.note}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}

export default function ResepPage() {
  const canIngredients = usePermission("ingredients.view");
  const [tab, setTab] = React.useState<"products" | "logs" | "productions">("products");
  const tabs = [
    { value: "products", label: "Produk & HPP", icon: ChefHat },
    { value: "logs", label: "Log Resep", icon: FileClock },
    { value: "productions", label: "Riwayat Produksi", icon: Factory },
  ] as const;

  return (
    <PageContainer>
      <PageHeader
        title="Resep & HPP"
        description="Susun komposisi bahan tiap produk untuk menghitung HPP, margin, dan berapa banyak yang bisa dibuat dari stok bahan."
        actions={
          canIngredients && (
            <Button asChild variant="outline">
              <Link href="/komposisi/">
                <FlaskConical /> Data Komposisi
              </Link>
            </Button>
          )
        }
      />
      <div className="mb-4 flex gap-2 overflow-x-auto" role="tablist" aria-label="Bagian resep">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={cn("flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors", tab === t.value ? "border-primary bg-primary-soft text-primary" : "bg-card hover:bg-accent")}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </div>
      <Card>{tab === "products" ? <ProductsTab /> : tab === "logs" ? <LogsTab /> : <ProductionsTab />}</Card>
    </PageContainer>
  );
}
