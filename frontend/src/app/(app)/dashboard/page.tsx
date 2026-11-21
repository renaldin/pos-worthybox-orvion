"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Banknote, Coins, PackageX, Receipt, ShoppingCart } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { SaleStatusBadge } from "@/components/sale-status";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState, Skeleton, StatCard } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api } from "@/lib/api";
import { formatDate, formatNumber, formatRupiah, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth";
import type { Product, Sale } from "@/types";

interface Summary {
  today: { sales: number; transactions: number; profit: number | null };
  yesterday: { sales: number; transactions: number; profit: number | null };
  low_stock_count: number;
  product_count: number;
}

const get = <T,>(url: string, params?: Record<string, unknown>) => async () => (await api.get<{ data: T }>(url, { params })).data.data;

/** Rp 1,2 jt / Rp 350 rb — untuk label sumbu */
function compact(n: number) {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000)} rb`;
  return String(n);
}

function Trend({ now, before }: { now: number; before: number }) {
  if (!before) return <span>Kemarin: -</span>;
  const pct = ((now - before) / Math.abs(before)) * 100;
  const up = pct >= 0;
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("inline-flex items-center font-semibold", up ? "text-success" : "text-destructive")}>
        {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
        {Math.abs(pct).toFixed(1)}%
      </span>
      dibanding kemarin
    </span>
  );
}

function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: { value: number; payload: Record<string, number | string> }[]; label?: string; format: (p: Record<string, number | string>, label?: string) => React.ReactNode }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-[var(--shadow-pop)]">{format(payload[0].payload, label)}</div>;
}

export default function DashboardPage() {
  const user = useAuth((s) => s.user);
  const canReports = usePermission("reports.view");
  const canStock = usePermission(["stock.view", "products.view"]);
  const canPos = usePermission("pos.access");
  const canCost = usePermission("products.view-cost");
  const [days, setDays] = React.useState(7);

  const summary = useQuery({ queryKey: ["dash-summary"], queryFn: get<Summary>("/dashboard/summary"), refetchInterval: 60_000 });
  const chart = useQuery({ queryKey: ["dash-chart", days], queryFn: get<{ date: string; sales: number; transactions: number; profit: number }[]>("/dashboard/sales-chart", { days }) });
  const top = useQuery({ queryKey: ["dash-top"], queryFn: get<{ name: string; qty: number; sales: number }[]>("/dashboard/top-products") });
  const methods = useQuery({ queryKey: ["dash-methods"], queryFn: get<{ name: string; amount: number; transactions: number }[]>("/dashboard/payment-methods") });
  const recent = useQuery({ queryKey: ["dash-recent"], queryFn: get<Sale[]>("/dashboard/recent-sales") });
  const low = useQuery({ queryKey: ["dash-low"], queryFn: get<Product[]>("/dashboard/low-stock") });

  const s = summary.data;
  const hour = new Date().getHours();
  const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
  const totalRange = chart.data?.reduce((a, d) => a + d.sales, 0) ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title={`${greet}, ${user?.name?.split(" ")[0] ?? ""}!`}
        description={`Ringkasan toko hari ini, ${formatDate(new Date(), "EEEE, d MMMM yyyy")}.`}
        actions={
          canPos && (
            <Button asChild>
              <Link href="/kasir/">
                <ShoppingCart /> Buka Kasir
              </Link>
            </Button>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Penjualan Hari Ini" value={formatRupiah(s?.today.sales)} icon={Banknote} loading={summary.isLoading} hint={s && <Trend now={s.today.sales} before={s.yesterday.sales} />} />
        <StatCard label="Jumlah Transaksi" value={formatNumber(s?.today.transactions)} icon={Receipt} tone="success" loading={summary.isLoading} hint={s && <Trend now={s.today.transactions} before={s.yesterday.transactions} />} />
        {canCost && (
          <StatCard label="Laba Kotor Hari Ini" value={formatRupiah(s?.today.profit ?? 0)} icon={Coins} tone="success" loading={summary.isLoading} hint={s && <Trend now={s.today.profit ?? 0} before={s.yesterday.profit ?? 0} />} />
        )}
        <StatCard
          label="Produk Stok Menipis"
          value={formatNumber(s?.low_stock_count)}
          icon={PackageX}
          tone={s?.low_stock_count ? "warning" : "primary"}
          loading={summary.isLoading}
          hint={s && `dari ${formatNumber(s.product_count)} produk aktif`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Penjualan Bersih"
            description={chart.data ? `Total ${days} hari: ${formatRupiah(totalRange)}` : " "}
            action={
              <div className="flex rounded-lg border p-0.5" role="group" aria-label="Rentang waktu">
                {[7, 30].map((d) => (
                  <button key={d} type="button" onClick={() => setDays(d)} className={cn("cursor-pointer rounded-md px-3 py-1 text-xs font-medium", days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {d} hari
                  </button>
                ))}
              </div>
            }
          />
          <div className="h-72 p-4">
            {chart.isLoading ? (
              <Skeleton className="size-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(d) => formatDate(d, days > 7 ? "d/M" : "EEE")} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis tickFormatter={compact} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                    content={
                      <ChartTooltip
                        format={(p) => (
                          <>
                            <p className="mb-1 font-semibold">{formatDate(String(p.date), "EEEE, d MMM yyyy")}</p>
                            <p>Penjualan: <b>{formatRupiah(Number(p.sales))}</b></p>
                            <p className="text-muted-foreground">
                              {p.transactions} transaksi{canCost && <> · laba {formatRupiah(Number(p.profit))}</>}
                            </p>
                          </>
                        )}
                      />
                    }
                  />
                  <Area type="monotone" dataKey="sales" stroke="var(--primary)" strokeWidth={2} fill="url(#salesFill)" activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Metode Pembayaran" description="30 hari terakhir" />
          <div className="h-72 p-4">
            {methods.isLoading ? (
              <Skeleton className="size-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={methods.data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={10}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" tick={{ fill: "var(--foreground)", fontSize: 12 }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip cursor={{ fill: "var(--accent)" }} content={<ChartTooltip format={(p) => <><p className="font-semibold">{p.name}</p><p>{formatRupiah(Number(p.amount))}</p><p className="text-muted-foreground">{p.transactions} transaksi</p></>} />} />
                  <Bar dataKey="amount" fill="var(--primary)" radius={[0, 4, 4, 0]} label={{ position: "insideRight", formatter: (v: unknown) => (Number(v) > 0 ? compact(Number(v)) : ""), fill: "var(--primary-foreground)", fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Produk Terlaris" description="30 hari terakhir, berdasarkan qty" />
          <div className="p-4">
            {top.isLoading ? (
              <Skeleton className="h-48" />
            ) : !top.data?.length ? (
              <EmptyState title="Belum ada penjualan" className="py-8" />
            ) : (
              <ol className="space-y-3">
                {top.data.map((p, i) => {
                  const max = top.data![0].qty || 1;
                  return (
                    <li key={p.name}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-bold", i === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{i + 1}</span>
                          <span className="truncate font-medium">{p.name}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatNumber(p.qty)} terjual</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted" title={formatRupiah(p.sales)}>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(p.qty / max) * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Transaksi Terbaru"
            action={
              <Button variant="link" size="sm" asChild>
                <Link href="/transaksi/">Lihat semua</Link>
              </Button>
            }
          />
          {recent.isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : !recent.data?.length ? (
            <EmptyState icon={Receipt} title="Belum ada transaksi" className="py-8" />
          ) : (
            <ul className="divide-y">
              {recent.data.map((sale) => (
                <li key={sale.id}>
                  <Link href={`/transaksi/detail/?id=${sale.id}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs font-semibold">{sale.invoice_number}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {sale.user?.name} · {sale.customer?.name ?? "Umum"} · {formatRelative(sale.sold_at)}
                      </p>
                    </div>
                    <SaleStatusBadge status={sale.status} />
                    <span className="w-28 text-right font-semibold tabular-nums">{formatRupiah(sale.grand_total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {canStock && !!low.data?.length && (
        <Card className="mt-6 border-warning/40">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-warning" /> Peringatan Stok Menipis
              </span>
            }
            description="Segera lakukan pembelian / stok masuk."
            action={
              <Button variant="outline" size="sm" asChild>
                <Link href="/stok/masuk/tambah/">Catat Stok Masuk</Link>
              </Button>
            }
          />
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {low.data.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <span className="truncate">{p.display_name}</span>
                <Badge variant={p.stock <= 0 ? "destructive" : "warning"}>
                  {p.stock} {p.unit?.abbreviation}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
      {!canReports && <p className="sr-only">Laporan detail tidak tersedia untuk role Anda.</p>}
    </PageContainer>
  );
}
