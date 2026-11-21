"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BarChart3, FileSpreadsheet, FileText } from "lucide-react";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { Card, EmptyState, Skeleton } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, blobErrorMessage, downloadFile } from "@/lib/api";
import { formatDate, formatDateTime, formatNumber, formatRupiah, startOfMonthStr, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Category, Report, ReportColumn } from "@/types";
import { format, subDays, startOfYear } from "date-fns";

const TYPES = [
  { value: "sales-daily", label: "Penjualan Harian" },
  { value: "sales-monthly", label: "Penjualan Bulanan" },
  { value: "products", label: "Per Produk" },
  { value: "categories", label: "Per Kategori" },
  { value: "cashiers", label: "Per Kasir" },
  { value: "payment-methods", label: "Metode Pembayaran" },
  { value: "profit-loss", label: "Laba Rugi" },
  { value: "stock", label: "Stok & Persediaan" },
  { value: "shifts", label: "Shift Kasir" },
];

/** Laporan yang hanya untuk akun manajemen (izin products.view-cost). */
const COST_ONLY = ["profit-loss"];

const CHART_KEY: Record<string, { x: string; y: string; label: string }> = {
  "sales-daily": { x: "period", y: "net", label: "Penjualan bersih" },
  "sales-monthly": { x: "period", y: "net", label: "Penjualan bersih" },
  "profit-loss": { x: "period", y: "profit", label: "Laba kotor" },
  categories: { x: "name", y: "sales", label: "Penjualan" },
  "payment-methods": { x: "name", y: "amount", label: "Nominal" },
  cashiers: { x: "name", y: "net", label: "Penjualan bersih" },
};

function fmt(value: unknown, type: ReportColumn["type"]) {
  if (value === null || value === undefined || value === "") return "-";
  switch (type) {
    case "money":
      return formatRupiah(Number(value));
    case "number":
      return formatNumber(Number(value));
    case "percent":
      return `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
    case "date":
      return formatDate(String(value));
    case "month":
      return formatDate(`${value}-01`, "MMMM yyyy");
    case "datetime":
      return formatDateTime(String(value).replace(" ", "T"));
    default:
      return String(value);
  }
}

const isNum = (t: ReportColumn["type"]) => t === "money" || t === "number" || t === "percent";

export default function LaporanPage() {
  const canExport = usePermission("reports.export");
  const canCost = usePermission("products.view-cost");
  const types = TYPES.filter((t) => canCost || !COST_ONLY.includes(t.value));
  const [type, setType] = React.useState("sales-daily");
  const [from, setFrom] = React.useState(startOfMonthStr());
  const [to, setTo] = React.useState(today());
  const [categoryId, setCategoryId] = React.useState("");
  const [lowOnly, setLowOnly] = React.useState(false);
  const [exporting, setExporting] = React.useState<"" | "xlsx" | "pdf">("");

  React.useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("type");
    if (t && TYPES.some((x) => x.value === t) && (canCost || !COST_ONLY.includes(t))) setType(t);
  }, [canCost]);
  const selectType = (t: string) => {
    setType(t);
    window.history.replaceState(null, "", `?type=${t}`);
  };

  const params = { from, to, category_id: categoryId || undefined, low_stock: lowOnly ? 1 : undefined };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["report", type, params],
    queryFn: async () => (await api.get<{ data: Report }>(`/reports/${type}`, { params })).data.data,
    placeholderData: keepPreviousData,
  });
  const { data: categories } = useQuery({ queryKey: ["categories", "options"], queryFn: async () => (await api.get<{ data: Category[] }>("/categories/options")).data.data });

  const presets: [string, () => [Date, Date]][] = [
    ["Hari ini", () => [new Date(), new Date()]],
    ["7 hari", () => [subDays(new Date(), 6), new Date()]],
    ["30 hari", () => [subDays(new Date(), 29), new Date()]],
    ["Bulan ini", () => [new Date(new Date().getFullYear(), new Date().getMonth(), 1), new Date()]],
    ["Tahun ini", () => [startOfYear(new Date()), new Date()]],
  ];

  const doExport = async (f: "xlsx" | "pdf") => {
    setExporting(f);
    try {
      await downloadFile(`/reports/${type}/export`, { ...params, format: f }, `laporan-${type}.${f}`);
      toast.success("File laporan berhasil diunduh.");
    } catch (e) {
      toast.error(await blobErrorMessage(e));
    } finally {
      setExporting("");
    }
  };

  const chart = CHART_KEY[type];
  const showCategory = type === "products" || type === "stock";

  return (
    <PageContainer>
      <PageHeader
        title="Laporan"
        description="Analisis penjualan, laba, stok, dan kinerja kasir."
        actions={
          canExport && (
            <>
              <Button variant="outline" onClick={() => doExport("xlsx")} loading={exporting === "xlsx"} disabled={!!exporting}>
                <FileSpreadsheet /> Excel
              </Button>
              <Button variant="outline" onClick={() => doExport("pdf")} loading={exporting === "pdf"} disabled={!!exporting}>
                <FileText /> PDF
              </Button>
            </>
          )
        }
      />

      <div className="scrollbar-thin -mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Jenis laporan">
        {types.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={type === t.value}
            onClick={() => selectType(t.value)}
            className={cn("shrink-0 cursor-pointer rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors", type === t.value ? "border-primary bg-primary-soft text-primary" : "bg-card hover:bg-accent")}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card className="mb-6 flex flex-wrap items-center gap-2 p-4">
        {type !== "stock" ? (
          <>
            <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="Dari tanggal" />
            <span className="text-sm text-muted-foreground">s/d</span>
            <Input type="date" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="Sampai tanggal" />
            <div className="flex flex-wrap gap-1">
              {presets.map(([label, fn]) => (
                <Button
                  key={label}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const [a, b] = fn();
                    setFrom(format(a, "yyyy-MM-dd"));
                    setTo(format(b, "yyyy-MM-dd"));
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Hanya stok menipis
          </label>
        )}
        {showCategory && (
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="ml-auto w-auto" aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {categories?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Card>

      {data && data.columns.some((c) => c.type === "money") && Object.keys(data.summary).length > 0 && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.columns
            .filter((c) => c.key in data.summary && c.type !== "text")
            .slice(-4)
            .map((c) => (
              <Card key={c.key} className="p-4">
                <p className="text-xs text-muted-foreground">Total {c.label}</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{fmt(data.summary[c.key], c.type)}</p>
              </Card>
            ))}
        </div>
      )}

      {chart && data && data.rows.length > 1 && (
        <Card className="mb-6 p-4">
          <p className="mb-2 text-sm font-semibold">{chart.label}</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis
                  dataKey={chart.x}
                  tickFormatter={(v) => (type === "sales-daily" || type === "profit-loss" ? formatDate(String(v), "d/M") : type === "sales-monthly" ? formatDate(`${v}-01`, "MMM yy") : String(v))}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={8}
                />
                <YAxis tickFormatter={(v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : Math.abs(v) >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(v))} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip
                  cursor={{ fill: "var(--accent)" }}
                  content={({ active, payload }) =>
                    active && payload?.length ? (
                      <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
                        <p className="font-semibold">{fmt(payload[0].payload[chart.x], data.columns.find((c) => c.key === chart.x)?.type ?? "text")}</p>
                        <p>
                          {chart.label}: <b>{formatRupiah(Number(payload[0].value))}</b>
                        </p>
                      </div>
                    ) : null
                  }
                />
                <Bar dataKey={chart.y} fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h3 className="font-semibold">{data?.title ?? "Laporan"}</h3>
            {data && <p className="text-xs text-muted-foreground">{type === "stock" ? "Posisi stok saat ini" : `${formatDate(data.from)} — ${formatDate(data.to)}`}</p>}
          </div>
          {isFetching && <span className="text-xs text-muted-foreground">Memuat…</span>}
        </div>
        {isLoading || !data ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-8" />
            ))}
          </div>
        ) : data.rows.length === 0 ? (
          <EmptyState icon={BarChart3} title="Tidak ada data" description="Tidak ada data pada periode/filter yang dipilih." />
        ) : (
          <div className="scrollbar-thin max-h-[36rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-muted-foreground">No</th>
                  {data.columns.map((c) => (
                    <th key={c.key} className={cn("whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase text-muted-foreground", isNum(c.type) ? "text-right" : "text-left")}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-2.5 text-muted-foreground">{i + 1}</td>
                    {data.columns.map((c) => (
                      <td key={c.key} className={cn("whitespace-nowrap px-4 py-2.5", isNum(c.type) && "text-right tabular-nums", c.key === "difference" && Number(r[c.key]) < 0 && "text-destructive")}>
                        {fmt(r[c.key], c.type)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {Object.keys(data.summary).length > 0 && (
                <tfoot className="sticky bottom-0 bg-muted font-semibold">
                  <tr>
                    <td className="px-4 py-3" />
                    {data.columns.map((c, i) => (
                      <td key={c.key} className={cn("whitespace-nowrap px-4 py-3", isNum(c.type) && "text-right tabular-nums")}>
                        {i === 0 ? "TOTAL" : c.key in data.summary ? fmt(data.summary[c.key], c.type) : ""}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
