"use client";

import { Banknote, CheckCircle2, CreditCard, Landmark, MessageCircle, Plus, Printer, QrCode, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Input, MoneyInput } from "@/components/ui/form";
import { usePrintReceipt } from "@/hooks/use-print-receipt";
import { formatRupiah } from "@/lib/format";
import { cn, waNumber } from "@/lib/utils";
import type { PaymentMethod, Sale } from "@/types";

export const METHODS: { value: PaymentMethod; label: string; icon: typeof Banknote }[] = [
  { value: "cash", label: "Tunai", icon: Banknote },
  { value: "qris", label: "QRIS", icon: QrCode },
  { value: "transfer", label: "Transfer", icon: Landmark },
  { value: "card", label: "Kartu", icon: CreditCard },
];

export interface PaymentRow {
  method: PaymentMethod;
  amount: number;
  reference: string;
}

/** Saran nominal uang tunai: uang pas + pecahan pembulatan ke atas. */
function quickAmounts(total: number): number[] {
  const set = new Set<number>([total]);
  [5000, 10000, 20000, 50000, 100000].forEach((d) => set.add(Math.ceil(total / d) * d));
  [50000, 100000, 200000].forEach((n) => n > total && set.add(n));
  return [...set].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 6);
}

export function PaymentModal({
  open,
  onOpenChange,
  total,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  total: number;
  onSubmit: (payments: PaymentRow[]) => void;
  submitting: boolean;
}) {
  const [rows, setRows] = React.useState<PaymentRow[]>([{ method: "cash", amount: total, reference: "" }]);
  const firstInput = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setRows([{ method: "cash", amount: total, reference: "" }]);
      setTimeout(() => firstInput.current?.select(), 80);
    }
  }, [open, total]);

  const paid = rows.reduce((s, r) => s + r.amount, 0);
  const nonCash = rows.filter((r) => r.method !== "cash").reduce((s, r) => s + r.amount, 0);
  const change = Math.max(0, paid - total);
  const short = Math.max(0, total - paid);
  const invalidNonCash = nonCash > total;
  const canPay = paid >= total && !invalidNonCash && total > 0;
  const split = rows.length > 1;

  const update = (i: number, patch: Partial<PaymentRow>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const setSingleMethod = (method: PaymentMethod) => setRows([{ method, amount: total, reference: "" }]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (canPay && !submitting) onSubmit(rows.filter((r) => r.amount > 0));
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Pembayaran" size="md">
      <form onSubmit={submit} className="space-y-5">
        <div className="rounded-xl bg-primary-soft p-4 text-center">
          <p className="text-sm text-primary">Total Tagihan</p>
          <p className="text-3xl font-bold tabular-nums text-primary">{formatRupiah(total)}</p>
        </div>

        {!split && (
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Metode pembayaran">
            {METHODS.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={rows[0].method === m.value}
                onClick={() => setSingleMethod(m.value)}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-medium transition-all",
                  rows[0].method === m.value ? "border-primary bg-primary-soft text-primary ring-2 ring-primary/20" : "hover:bg-accent",
                )}
              >
                <m.icon className="size-5" />
                {m.label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {rows.map((r, i) => (
            <div key={i} className={cn(split && "rounded-xl border p-3")}>
              {split && (
                <div className="mb-2 flex items-center gap-2">
                  <select value={r.method} onChange={(e) => update(i, { method: e.target.value as PaymentMethod })} className="h-9 flex-1 cursor-pointer rounded-lg border bg-card px-2 text-sm" aria-label={`Metode pembayaran ${i + 1}`}>
                    {METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} aria-label="Hapus pembayaran">
                    <Trash2 />
                  </Button>
                </div>
              )}
              <MoneyInput ref={i === 0 ? firstInput : undefined} value={r.amount} onValueChange={(v) => update(i, { amount: v })} className="h-12 text-lg font-semibold" aria-label="Nominal dibayar" />
              {r.method === "cash" && !split && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {quickAmounts(total).map((v) => (
                    <Button key={v} type="button" size="sm" variant={r.amount === v ? "soft" : "outline"} onClick={() => update(i, { amount: v })}>
                      {v === total ? "Uang pas" : formatRupiah(v)}
                    </Button>
                  ))}
                </div>
              )}
              {r.method !== "cash" && <Input className="mt-2" placeholder="No. referensi / approval (opsional)" value={r.reference} onChange={(e) => update(i, { reference: e.target.value })} />}
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              setRows((rs) => {
                const rest = Math.max(0, total - rs.reduce((s, x) => s + x.amount, 0));
                return [...rs, { method: rs.some((x) => x.method === "cash") ? "qris" : "cash", amount: rest, reference: "" }];
              })
            }
          >
            <Plus /> {split ? "Tambah metode" : "Pembayaran campuran (split)"}
          </Button>
        </div>

        <div className="space-y-1.5 rounded-xl border p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Dibayar</span>
            <span className="font-medium tabular-nums">{formatRupiah(paid)}</span>
          </div>
          {short > 0 ? (
            <div className="flex justify-between text-destructive">
              <span>Kurang</span>
              <span className="font-semibold tabular-nums">{formatRupiah(short)}</span>
            </div>
          ) : (
            <div className="flex justify-between text-lg">
              <span className="font-semibold">Kembalian</span>
              <span className="font-bold tabular-nums text-success">{formatRupiah(change)}</span>
            </div>
          )}
          {invalidNonCash && <p className="text-xs text-destructive">Pembayaran non-tunai tidak boleh melebihi total. Kembalian hanya untuk tunai.</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={!canPay} loading={submitting}>
          <CheckCircle2 /> Selesaikan Pembayaran <span className="ml-1 text-xs opacity-70">(Enter)</span>
        </Button>
      </form>
    </Modal>
  );
}

export function SuccessModal({ sale, onClose }: { sale: Sale | null; onClose: () => void }) {
  const newBtn = React.useRef<HTMLButtonElement>(null);
  const { print, printing, auto } = usePrintReceipt();
  React.useEffect(() => {
    if (sale) setTimeout(() => newBtn.current?.focus(), 80);
  }, [sale]);
  if (!sale) return null;
  const phone = sale.customer?.phone;
  const waText = encodeURIComponent(
    `Terima kasih telah berbelanja!\nNo: ${sale.invoice_number}\nTotal: ${formatRupiah(sale.grand_total)}\nBayar: ${formatRupiah(sale.paid_amount)}\nKembali: ${formatRupiah(sale.change_amount)}`,
  );

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Transaksi berhasil" size="sm">
      <div className="text-center">
        <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="size-9" />
        </div>
        <p className="font-mono text-sm text-muted-foreground">{sale.invoice_number}</p>
        <p className="mt-3 text-sm text-muted-foreground">Kembalian</p>
        <p className="text-4xl font-bold tabular-nums text-success">{formatRupiah(sale.change_amount)}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Total {formatRupiah(sale.grand_total)} · Dibayar {formatRupiah(sale.paid_amount)}
        </p>
      </div>
      <div className="mt-6 grid gap-2">
        <Button variant="outline" onClick={() => print(sale.id)} loading={printing}>
          <Printer /> {auto ? "Cetak Ulang Struk" : "Cetak Struk"}
        </Button>
        <Button variant="outline" asChild>
          <a href={`https://wa.me/${phone ? waNumber(phone) : ""}?text=${waText}`} target="_blank" rel="noreferrer">
            <MessageCircle /> Kirim via WhatsApp
          </a>
        </Button>
        <Button ref={newBtn} onClick={onClose}>
          Transaksi Baru
        </Button>
      </div>
    </Modal>
  );
}
