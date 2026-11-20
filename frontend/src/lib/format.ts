import { format, formatDistanceToNow, parseISO } from "date-fns";
import { id } from "date-fns/locale";

const rupiah = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** Rp 1.234.567 */
export function formatRupiah(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  return (n < 0 ? "-Rp " : "Rp ") + rupiah.format(Math.abs(Math.round(n)));
}

/** 1.234.567 */
export function formatNumber(value: number | null | undefined): string {
  return rupiah.format(Number(value ?? 0));
}

function toDate(value: string | Date): Date {
  return typeof value === "string" ? parseISO(value) : value;
}

export function formatDate(value?: string | Date | null, pattern = "d MMM yyyy"): string {
  if (!value) return "-";
  return format(toDate(value), pattern, { locale: id });
}

export function formatDateTime(value?: string | Date | null): string {
  return formatDate(value, "d MMM yyyy, HH:mm");
}

export function formatRelative(value?: string | null): string {
  if (!value) return "-";
  return formatDistanceToNow(parseISO(value), { addSuffix: true, locale: id });
}

/** "1.234.567" atau "Rp 1.234.567" → 1234567 */
export function parseNumber(value: string): number {
  const n = parseInt(value.replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

export function today(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function startOfMonthStr(): string {
  const d = new Date();
  return format(new Date(d.getFullYear(), d.getMonth(), 1), "yyyy-MM-dd");
}
