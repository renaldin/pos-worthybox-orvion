"use client";

import { Badge } from "@/components/ui/misc";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { formatQty, formatUnitCost } from "@/lib/ingredient";
import type { RecipeCalcLine, RecipeLog } from "@/types";

/** Tabel komposisi dari snapshot (log resep / produksi). */
export function SnapshotTable({ items, showStock = false }: { items: RecipeCalcLine[]; showStock?: boolean }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs uppercase text-muted-foreground">
          <th className="py-2">Bahan</th>
          <th className="py-2 text-right">Jumlah</th>
          <th className="py-2 text-right">Harga</th>
          <th className="py-2 text-right">Biaya</th>
          {showStock && <th className="py-2 text-right">Stok</th>}
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i.ingredient_id} className="border-b last:border-0">
            <td className="py-2">{i.name}</td>
            <td className="py-2 text-right tabular-nums">{formatQty(i.qty, i.base_unit, true)}</td>
            <td className="py-2 text-right tabular-nums text-muted-foreground">{formatUnitCost(i.cost_per_unit, i.base_unit)}</td>
            <td className="py-2 text-right font-medium tabular-nums">{formatRupiah(i.cost)}</td>
            {showStock && <td className="py-2 text-right tabular-nums">{formatQty(i.stock ?? 0, i.base_unit)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Isi detail satu versi resep (dipakai di modal log). */
export function RecipeLogDetail({ log }: { log: RecipeLog }) {
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">Hasil per resep</p>
          <p className="font-semibold">{log.snapshot.yield_qty} unit</p>
        </div>
        <div className="rounded-lg bg-muted px-3 py-2">
          <p className="text-xs text-muted-foreground">Biaya per resep</p>
          <p className="font-semibold tabular-nums">{formatRupiah(log.total_cost)}</p>
        </div>
        <div className="rounded-lg bg-primary-soft px-3 py-2">
          <p className="text-xs text-muted-foreground">HPP per unit</p>
          <p className="font-bold text-primary tabular-nums">{formatRupiah(log.unit_cost)}</p>
        </div>
      </div>
      <SnapshotTable items={log.snapshot.items} />
      {log.snapshot.notes && (
        <p className="whitespace-pre-line rounded-lg border p-3 text-muted-foreground">
          <b className="text-foreground">Catatan resep:</b> {log.snapshot.notes}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {log.action_label} oleh {log.user?.name ?? "Sistem"} · {formatDateTime(log.created_at)}
        {log.note && ` · ${log.note}`}
      </p>
    </div>
  );
}

/** Badge margin: merah < 0%, kuning < 20%, hijau ≥ 20%. */
export function MarginBadge({ margin }: { margin: number | null }) {
  if (margin === null || !Number.isFinite(margin)) return <span className="text-muted-foreground">-</span>;
  return <Badge variant={margin < 0 ? "destructive" : margin < 20 ? "warning" : "success"}>{margin.toFixed(1)}%</Badge>;
}
