"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Eye, StopCircle } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { OpenShiftForm } from "@/components/pos/shift-gate";
import { ShiftSummaryView } from "@/components/shift-summary";
import { Button } from "@/components/ui/button";
import { type ColumnDef, DataTable, useServerTable } from "@/components/ui/data-table";
import { confirm, Modal } from "@/components/ui/dialog";
import { Field, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader, EmptyState, Skeleton } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import type { Shift } from "@/types";

function CurrentShift() {
  const qc = useQueryClient();
  const [actual, setActual] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const [closed, setClosed] = React.useState<Shift | null>(null);
  const { data: shift, isLoading } = useQuery({
    queryKey: ["shift-current"],
    queryFn: async () => (await api.get<{ data: Shift | null }>("/shifts/current")).data.data,
    refetchInterval: 60_000,
  });

  const close = useMutation({
    mutationFn: async () => (await api.post<{ data: Shift; message: string }>(`/shifts/${shift!.id}/close`, { actual_cash: actual, notes: notes || null })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      setClosed(res.data);
      qc.invalidateQueries({ queryKey: ["shift-current"] });
      qc.invalidateQueries({ queryKey: ["shifts"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <Skeleton className="h-64 w-full rounded-xl" />;

  if (!shift)
    return (
      <Card>
        <CardHeader title="Buka Shift Baru" description="Anda belum memiliki shift aktif." />
        <CardBody className="max-w-md">
          <OpenShiftForm />
        </CardBody>
        <Modal open={!!closed} onOpenChange={() => setClosed(null)} title="Ringkasan Shift" description={closed ? `${formatDateTime(closed.opened_at)} — ${formatDateTime(closed.closed_at)}` : ""} size="lg">
          {closed?.summary && <ShiftSummaryView summary={closed.summary} actualCash={closed.actual_cash} />}
        </Modal>
      </Card>
    );

  const doClose = async () => {
    const diff = actual - (shift.summary?.expected_cash ?? 0);
    if (
      await confirm({
        title: "Tutup shift sekarang?",
        description: diff === 0 ? "Uang fisik sesuai dengan kas seharusnya." : `Terdapat selisih kas ${formatRupiah(diff)}. Pastikan uang fisik sudah dihitung ulang.`,
        variant: "default",
        confirmText: "Tutup Shift",
      })
    )
      close.mutate();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              Shift Aktif <Badge variant="success">Berjalan</Badge>
            </span>
          }
          description={`Dibuka ${formatDateTime(shift.opened_at)} oleh ${shift.user?.name}`}
        />
        <CardBody>{shift.summary && <ShiftSummaryView summary={shift.summary} actualCash={actual || null} />}</CardBody>
      </Card>
      <Card>
        <CardHeader title="Tutup Shift" description="Hitung uang fisik di laci kasir." />
        <CardBody className="space-y-4">
          <Field label="Uang fisik di laci" htmlFor="actual_cash">
            <MoneyInput id="actual_cash" value={actual} onValueChange={setActual} className="h-12 text-lg font-semibold" />
          </Field>
          <Field label="Catatan" htmlFor="close_notes">
            <Textarea id="close_notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Button variant="destructive" size="lg" className="w-full" onClick={doClose} loading={close.isPending}>
            <StopCircle /> Tutup Shift
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}

export default function ShiftPage() {
  const canOpen = usePermission("shifts.open");
  const canAll = usePermission("shifts.view-all");
  const [status, setStatus] = React.useState("");
  const [detail, setDetail] = React.useState<Shift | null>(null);
  const table = useServerTable<Shift>("shifts", "/shifts", { filters: { status }, defaultSort: { id: "opened_at", desc: true } });

  const showDetail = async (s: Shift) => {
    try {
      setDetail((await api.get<{ data: Shift }>(`/shifts/${s.id}`)).data.data);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const columns: ColumnDef<Shift, unknown>[] = [
    { id: "user", header: "Kasir", cell: ({ row }) => <span className="font-medium">{row.original.user?.name}</span> },
    { accessorKey: "opened_at", header: "Dibuka", meta: { sortKey: "opened_at" }, cell: ({ row }) => formatDateTime(row.original.opened_at) },
    { accessorKey: "closed_at", header: "Ditutup", meta: { sortKey: "closed_at" }, cell: ({ row }) => (row.original.closed_at ? formatDateTime(row.original.closed_at) : <Badge variant="success">Aktif</Badge>) },
    { accessorKey: "sales_count", header: "Transaksi", meta: { className: "text-right", headerClassName: "text-right" } },
    { accessorKey: "opening_cash", header: "Modal", meta: { className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => formatRupiah(row.original.opening_cash) },
    { accessorKey: "expected_cash", header: "Kas Seharusnya", meta: { className: "text-right tabular-nums", headerClassName: "text-right" }, cell: ({ row }) => (row.original.expected_cash !== null ? formatRupiah(row.original.expected_cash) : "-") },
    {
      accessorKey: "difference",
      header: "Selisih",
      meta: { sortKey: "difference", className: "text-right tabular-nums", headerClassName: "text-right" },
      cell: ({ row: { original: s } }) => (s.difference === null ? "-" : <span className={s.difference === 0 ? "text-success" : "font-semibold text-destructive"}>{formatRupiah(s.difference)}</span>),
    },
    {
      id: "a",
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => (
        <Button variant="ghost" size="icon-sm" onClick={() => showDetail(row.original)} aria-label="Lihat ringkasan">
          <Eye />
        </Button>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader title="Shift Kasir" description="Buka/tutup shift dan lihat rekap kas setiap shift." />
      <div className="space-y-6">
        {canOpen && <CurrentShift />}
        <Card>
          <CardHeader title={canAll ? "Riwayat Semua Shift" : "Riwayat Shift Saya"} />
          <DataTable
            columns={columns}
            table={table}
            hideSearch
            toolbar={
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter status">
                <option value="">Semua status</option>
                <option value="open">Aktif</option>
                <option value="closed">Ditutup</option>
              </Select>
            }
            empty={<EmptyState icon={Clock} title="Belum ada riwayat shift" />}
          />
        </Card>
      </div>
      <Modal open={!!detail} onOpenChange={() => setDetail(null)} title={`Ringkasan Shift — ${detail?.user?.name ?? ""}`} description={detail ? `${formatDateTime(detail.opened_at)} — ${detail.closed_at ? formatDateTime(detail.closed_at) : "sekarang"}` : ""} size="lg">
        {detail?.summary && <ShiftSummaryView summary={detail.summary} />}
        {detail?.notes && <p className="mt-4 rounded-lg bg-muted p-3 text-sm">Catatan: {detail.notes}</p>}
      </Modal>
    </PageContainer>
  );
}
