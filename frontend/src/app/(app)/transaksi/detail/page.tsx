"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Printer, Undo2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { Suspense } from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { METHODS } from "@/components/pos/payment-modal";
import { SaleStatusBadge } from "@/components/sale-status";
import { Button } from "@/components/ui/button";
import { confirmWithReason, Modal } from "@/components/ui/dialog";
import { Field, NumberStepper, Select, Textarea } from "@/components/ui/form";
import { Card, CardBody, CardHeader, EmptyState, Skeleton } from "@/components/ui/misc";
import { usePermission } from "@/hooks";
import { usePrintReceipt } from "@/hooks/use-print-receipt";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import type { PaymentMethod, Sale } from "@/types";

function ReturnModal({ sale, open, onOpenChange }: { sale: Sale; open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const [qty, setQty] = React.useState<Record<number, number>>({});
  const [reason, setReason] = React.useState("");
  const [method, setMethod] = React.useState<PaymentMethod>("cash");
  React.useEffect(() => {
    if (open) {
      setQty({});
      setReason("");
    }
  }, [open]);

  const ratio = sale.subtotal > 0 ? sale.grand_total / sale.subtotal : 0;
  const estimate = (sale.items ?? []).reduce((s, i) => s + Math.round((i.subtotal / i.qty) * ratio) * (qty[i.id] ?? 0), 0);
  const any = Object.values(qty).some((v) => v > 0);

  const submit = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/sales/${sale.id}/returns`, {
          reason,
          refund_method: method,
          items: Object.entries(qty)
            .filter(([, v]) => v > 0)
            .map(([id, v]) => ({ sale_item_id: Number(id), qty: v })),
        })
      ).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["sale", sale.id] });
      qc.invalidateQueries({ queryKey: ["sales"] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Retur Penjualan"
      description={`${sale.invoice_number} — stok akan dikembalikan.`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button variant="destructive" disabled={!any || reason.trim().length < 5} loading={submit.isPending} onClick={() => submit.mutate()}>
            <Undo2 /> Proses Retur ({formatRupiah(estimate)})
          </Button>
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-muted-foreground">
              <th className="py-2">Produk</th>
              <th className="py-2 text-right">Dibeli</th>
              <th className="py-2 text-right">Sudah retur</th>
              <th className="w-28 py-2 text-right">Qty retur</th>
            </tr>
          </thead>
          <tbody>
            {sale.items?.map((i) => {
              const max = i.qty - i.returned_qty;
              return (
                <tr key={i.id} className="border-b last:border-0">
                  <td className="py-2">{i.product_name}</td>
                  <td className="py-2 text-right">{i.qty}</td>
                  <td className="py-2 text-right">{i.returned_qty}</td>
                  <td className="py-2 text-right">
                    <NumberStepper
                      size="sm"
                      min={0}
                      max={max}
                      disabled={max <= 0}
                      value={qty[i.id] ?? 0}
                      onChange={(v) => setQty({ ...qty, [i.id]: v })}
                      className="ml-auto max-w-36"
                      aria-label={`qty retur ${i.product_name}`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Pengembalian dana via" htmlFor="refund_method">
          <Select id="refund_method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Alasan retur" htmlFor="return_reason" required hint="Minimal 5 karakter.">
          <Textarea id="return_reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="contoh: kemasan rusak" />
        </Field>
      </div>
    </Modal>
  );
}

function Detail() {
  const id = Number(useSearchParams().get("id"));
  const qc = useQueryClient();
  const canVoid = usePermission("sales.void");
  const canReturn = usePermission("sales.return");
  const { print, printing } = usePrintReceipt();
  const [returnOpen, setReturnOpen] = React.useState(false);

  const { data: sale, isLoading, isError } = useQuery({
    queryKey: ["sale", id],
    queryFn: async () => (await api.get<{ data: Sale }>(`/sales/${id}`)).data.data,
    enabled: !!id,
  });

  const voidSale = async () => {
    const reason = await confirmWithReason({
      title: "Void transaksi ini?",
      description: `Transaksi ${sale!.invoice_number} senilai ${formatRupiah(sale!.grand_total)} akan dibatalkan dan stok dikembalikan. Tindakan ini tercatat di log aktivitas.`,
      confirmText: "Void Transaksi",
      reasonLabel: "Alasan void",
    });
    if (reason === null) return;
    try {
      const res = await api.post(`/sales/${id}/void`, { reason });
      toast.success(res.data.message);
      qc.invalidateQueries({ queryKey: ["sale", id] });
      qc.invalidateQueries({ queryKey: ["sales"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (isError) return <EmptyState title="Transaksi tidak ditemukan" description="Transaksi tidak ada atau Anda tidak memiliki akses." className="py-24" />;
  if (isLoading || !sale)
    return (
      <PageContainer className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-96 w-full" />
      </PageContainer>
    );

  const returnable = sale.status === "completed" || sale.status === "partially_returned";

  return (
    <PageContainer className="max-w-6xl">
      <PageHeader
        title={sale.invoice_number}
        breadcrumb={sale.invoice_number}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {formatDateTime(sale.sold_at)} · Kasir {sale.user?.name} <SaleStatusBadge status={sale.status} />
          </span>
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/transaksi/">
                <ArrowLeft /> Kembali
              </Link>
            </Button>
            <Button variant="outline" onClick={() => print(sale.id)} loading={printing}>
              <Printer /> Cetak Struk
            </Button>
            {canReturn && returnable && (
              <Button variant="outline" onClick={() => setReturnOpen(true)}>
                <Undo2 /> Retur
              </Button>
            )}
            {canVoid && sale.status === "completed" && (
              <Button variant="destructive" onClick={voidSale}>
                <Ban /> Void
              </Button>
            )}
          </>
        }
      />

      {sale.status === "void" && (
        <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive">
          <b>Transaksi dibatalkan</b> oleh {sale.voider?.name} pada {formatDateTime(sale.voided_at)}. Alasan: {sale.void_reason}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Item" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <th className="px-5 py-3">Produk</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Harga</th>
                  <th className="px-3 py-3 text-right">Diskon</th>
                  <th className="px-5 py-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {sale.items?.map((i) => (
                  <tr key={i.id} className="border-b last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-medium">{i.product_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.sku}
                        {i.note && ` · ${i.note}`}
                        {i.returned_qty > 0 && <span className="text-warning"> · diretur {i.returned_qty}</span>}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(i.qty)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatRupiah(i.unit_price)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-destructive">{i.discount_amount ? `-${formatRupiah(i.discount_amount)}` : "-"}</td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums">{formatRupiah(i.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Ringkasan" />
            <CardBody className="space-y-2 text-sm">
              {[
                ["Pelanggan", sale.customer?.name ?? "Umum"],
                ["Subtotal", formatRupiah(sale.subtotal)],
                ...(sale.discount_amount ? [["Diskon", `-${formatRupiah(sale.discount_amount)}`]] : []),
                ...(sale.tax_amount ? [[`Pajak ${sale.tax_rate}%`, formatRupiah(sale.tax_amount)]] : []),
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between">
                  <span className="text-muted-foreground">{l}</span>
                  <span className="tabular-nums">{v}</span>
                </div>
              ))}
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>Total</span>
                <span className="tabular-nums">{formatRupiah(sale.grand_total)}</span>
              </div>
              {sale.payments?.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span className="text-muted-foreground">
                    {p.method_label} {p.reference && <span className="text-xs">({p.reference})</span>}
                  </span>
                  <span className="tabular-nums">{formatRupiah(p.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Kembalian</span>
                <span className="tabular-nums">{formatRupiah(sale.change_amount)}</span>
              </div>
              {sale.refunded_amount > 0 && (
                <div className="flex justify-between font-medium text-warning">
                  <span>Total diretur</span>
                  <span className="tabular-nums">-{formatRupiah(sale.refunded_amount)}</span>
                </div>
              )}
              {sale.note && <p className="rounded-lg bg-muted p-2 text-xs">Catatan: {sale.note}</p>}
            </CardBody>
          </Card>

          {!!sale.returns?.length && (
            <Card>
              <CardHeader title="Riwayat Retur" />
              <CardBody className="space-y-3 text-sm">
                {sale.returns.map((r) => (
                  <div key={r.id} className="rounded-lg border p-3">
                    <div className="flex justify-between font-medium">
                      <span className="font-mono text-xs">{r.return_number}</span>
                      <span className="tabular-nums">{formatRupiah(r.total_refund)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(r.returned_at)} · {r.user?.name}
                    </p>
                    <ul className="mt-1 text-xs">
                      {r.items?.map((i) => (
                        <li key={i.id}>
                          {i.product_name} × {i.qty}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs italic">“{r.reason}”</p>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
      <ReturnModal sale={sale} open={returnOpen} onOpenChange={setReturnOpen} />
    </PageContainer>
  );
}

export default function DetailTransaksiPage() {
  return (
    <Suspense fallback={<PageContainer><Skeleton className="h-96 w-full" /></PageContainer>}>
      <Detail />
    </Suspense>
  );
}
