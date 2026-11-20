"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileClock, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { confirm, Modal } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { api, blobErrorMessage, errorMessage, downloadFile } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/stores/auth";
import type { ActivityLog } from "@/types";

const TONE: Record<string, "destructive" | "warning" | "success" | "default" | "muted"> = {
  sale_void: "destructive",
  sale_return: "warning",
  login_failed: "destructive",
  price_change: "warning",
  stock_adjustment: "warning",
  stock_opname: "warning",
  login: "success",
};

export default function LogPage() {
  const [action, setAction] = React.useState("");
  const [userId, setUserId] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [detail, setDetail] = React.useState<ActivityLog | null>(null);
  const table = useServerTable<ActivityLog>("activity-logs", "/activity-logs", { filters: { action, user_id: userId, from, to }, perPage: 20 });
  const actions = (table.query.data?.meta.actions as { value: string; label: string }[] | undefined) ?? [];
  const canExport = useAuth((s) => s.can("activity-logs.export"));
  const canClear = useAuth((s) => s.can("activity-logs.clear"));
  const queryClient = useQueryClient();
  const [exporting, setExporting] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const totalAll = (table.query.data?.meta.total_all as number | undefined) ?? 0;
  const hasFilter = !!(action || userId || from || to || table.search);

  const exportLogs = async () => {
    setExporting(true);
    try {
      await downloadFile("/activity-logs/export", { action, user_id: userId, from, to, search: table.search || undefined }, "log-aktivitas.csv");
      toast.success("Log aktivitas berhasil diexport.");
      queryClient.invalidateQueries({ queryKey: ["activity-logs"] });
    } catch (e) {
      toast.error(await blobErrorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const clearLogs = async () => {
    const ok = await confirm({
      title: "Hapus semua log aktivitas?",
      description: (
        <span>
          Sebanyak <b>{totalAll.toLocaleString("id-ID")}</b> log akan dihapus permanen (filter tidak berlaku) dan tidak bisa dikembalikan.
          Disarankan <b>Export</b> terlebih dahulu sebagai arsip.
        </span>
      ),
      confirmText: "Ya, hapus semua",
      variant: "destructive",
    });
    if (!ok) return;
    setClearing(true);
    try {
      const res = await api.delete<{ message: string }>("/activity-logs");
      toast.success(res.data.message);
      table.setPage(1);
      queryClient.invalidateQueries({ queryKey: ["activity-logs"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setClearing(false);
    }
  };

  const { data: users } = useQuery({ queryKey: ["users", "options"], queryFn: async () => (await api.get<{ data: { id: number; name: string }[] }>("/users/options")).data.data });

  const columns: ColumnDef<ActivityLog, unknown>[] = [
    { accessorKey: "created_at", header: "Waktu", cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.created_at)}</span> },
    { id: "user", header: "Pengguna", cell: ({ row }) => row.original.user?.name ?? <span className="text-muted-foreground">Sistem</span> },
    { accessorKey: "action_label", header: "Aksi", cell: ({ row }) => <Badge variant={TONE[row.original.action] ?? "muted"}>{row.original.action_label}</Badge> },
    { accessorKey: "description", header: "Keterangan", cell: ({ row }) => <span className="line-clamp-2 max-w-xl">{row.original.description}</span> },
    { accessorKey: "ip_address", header: "IP", cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.ip_address}</span> },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Log Aktivitas"
        description="Jejak aksi penting: login, void, retur, perubahan harga, penyesuaian stok, dan lainnya."
        actions={
          (canExport || canClear) && (
            <>
              {canExport && (
                <Button variant="outline" onClick={exportLogs} loading={exporting} title={hasFilter ? "Export sesuai filter yang aktif" : "Export semua log"}>
                  <Download /> {hasFilter ? "Export (sesuai filter)" : "Export CSV"}
                </Button>
              )}
              {canClear && (
                <Button variant="destructive" onClick={clearLogs} loading={clearing} disabled={totalAll === 0}>
                  <Trash2 /> Hapus Semua Log
                </Button>
              )}
            </>
          )
        }
      />
      <Card>
        <DataTable
          columns={columns}
          table={table}
          onRowClick={setDetail}
          searchPlaceholder="Cari keterangan..."
          toolbar={
            <>
              <Select value={action} onChange={(e) => setAction(e.target.value)} className="w-auto" aria-label="Filter aksi">
                <option value="">Semua aksi</option>
                {actions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </Select>
              <Select value={userId} onChange={(e) => setUserId(e.target.value)} className="w-auto" aria-label="Filter pengguna">
                <option value="">Semua pengguna</option>
                {users?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="Dari tanggal" />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="Sampai tanggal" />
            </>
          }
          empty={<EmptyState icon={FileClock} title="Belum ada aktivitas" />}
        />
      </Card>
      <Modal open={!!detail} onOpenChange={() => setDetail(null)} title={detail?.action_label ?? ""} description={detail ? `${formatDateTime(detail.created_at)} · ${detail.user?.name ?? "Sistem"}` : ""} size="lg">
        {detail && (
          <div className="space-y-3 text-sm">
            <p>{detail.description}</p>
            {detail.properties && <pre className="scrollbar-thin max-h-72 overflow-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(detail.properties, null, 2)}</pre>}
            <p className="text-xs text-muted-foreground">
              IP {detail.ip_address} · {detail.user_agent}
            </p>
          </div>
        )}
      </Modal>
    </PageContainer>
  );
}
