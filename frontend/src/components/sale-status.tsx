import { Badge } from "@/components/ui/misc";
import type { SaleStatus } from "@/types";

const MAP: Record<SaleStatus, { label: string; variant: "success" | "warning" | "destructive" | "muted" }> = {
  completed: { label: "Selesai", variant: "success" },
  partially_returned: { label: "Retur Sebagian", variant: "warning" },
  returned: { label: "Diretur", variant: "muted" },
  void: { label: "Void", variant: "destructive" },
};

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  const s = MAP[status] ?? MAP.completed;
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export const SALE_STATUS_OPTIONS = Object.entries(MAP).map(([value, v]) => ({ value, label: v.label }));
