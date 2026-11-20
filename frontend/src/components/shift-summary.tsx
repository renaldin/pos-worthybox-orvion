import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShiftSummary } from "@/types";

export function ShiftSummaryView({ summary, actualCash }: { summary: ShiftSummary; actualCash?: number | null }) {
  const actual = actualCash ?? summary.actual_cash;
  const diff = actual !== null && actual !== undefined ? actual - summary.expected_cash : null;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Transaksi", String(summary.transaction_count)],
          ["Total Penjualan", formatRupiah(summary.total_sales)],
          ["Diskon", formatRupiah(summary.total_discount)],
          ["Void", String(summary.void_count)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-lg bg-muted/60 p-3">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="mt-0.5 font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Per Metode Pembayaran</p>
          <dl className="space-y-1.5">
            {summary.payment_methods.map((m) => (
              <div key={m.method} className="flex justify-between">
                <dt>
                  {m.label} <span className="text-xs text-muted-foreground">({m.count})</span>
                </dt>
                <dd className="tabular-nums">{formatRupiah(m.amount)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rekap Kas Tunai</p>
          <dl className="space-y-1.5">
            <div className="flex justify-between">
              <dt>Modal awal</dt>
              <dd className="tabular-nums">{formatRupiah(summary.opening_cash)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Penjualan tunai (bersih)</dt>
              <dd className="tabular-nums">+{formatRupiah(summary.cash_sales)}</dd>
            </div>
            {summary.cash_refunds > 0 && (
              <div className="flex justify-between">
                <dt>Refund tunai</dt>
                <dd className="tabular-nums text-destructive">-{formatRupiah(summary.cash_refunds)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t pt-1.5 font-semibold">
              <dt>Kas seharusnya</dt>
              <dd className="tabular-nums">{formatRupiah(summary.expected_cash)}</dd>
            </div>
            {actual !== null && actual !== undefined && (
              <>
                <div className="flex justify-between">
                  <dt>Uang fisik</dt>
                  <dd className="tabular-nums">{formatRupiah(actual)}</dd>
                </div>
                <div className={cn("flex justify-between font-bold", diff === 0 ? "text-success" : "text-destructive")}>
                  <dt>Selisih</dt>
                  <dd className="tabular-nums">
                    {diff! > 0 ? "+" : ""}
                    {formatRupiah(diff)}
                  </dd>
                </div>
              </>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
}
